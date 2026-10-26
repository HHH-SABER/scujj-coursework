'use strict';

/**
 * 用友分析云（Analysis Cloud）HTTP 客户端
 * 只依赖 Node.js 18+ 内置能力（fetch），无需第三方包。
 */

const DEFAULT_BASE = 'http://192.168.2.236:8080';

/** 业务错误：服务端返回 result!=0 或 HTTP 非 2xx */
class ApiError extends Error {
  constructor(message, { status, code, path, detail, raw } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.path = path;
    this.detail = detail;
    this.raw = raw;
  }
}

/** 会话失效：需要重新登录 */
class AuthError extends ApiError {
  constructor(message, info) {
    super(message, info);
    this.name = 'AuthError';
  }
}

class ACClient {
  /**
   * @param {object} opts
   * @param {string} [opts.baseUrl]  例如 http://192.168.2.236:8080
   * @param {string} [opts.sessionId] SHAREJSESSIONID 的值
   * @param {string} [opts.cookie]    完整 cookie 串（优先于 sessionId）
   * @param {number} [opts.timeout]   单次请求超时 ms
   */
  constructor(opts = {}) {
    this.baseUrl = (opts.baseUrl || process.env.AC_BASE_URL || DEFAULT_BASE).replace(/\/+$/, '');
    const sid = opts.sessionId || process.env.AC_SESSION_ID || '';
    this.cookie = opts.cookie || process.env.AC_COOKIE || (sid ? `SHAREJSESSIONID=${sid}` : '');
    this.timeout = opts.timeout || Number(process.env.AC_TIMEOUT || 30000);
  }

  get configured() {
    return Boolean(this.cookie);
  }

  async raw(method, path, { body, headers = {}, timeout } = {}) {
    if (!this.configured) {
      throw new AuthError('未配置会话凭证：请设置 AC_SESSION_ID（SHAREJSESSIONID）或 AC_COOKIE', { path });
    }
    const url = this.baseUrl + (path.startsWith('/') ? path : '/' + path);
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), timeout || this.timeout);
    let res;
    try {
      res = await fetch(url, {
        method,
        headers: {
          Accept: 'application/json, text/plain, */*',
          Cookie: this.cookie,
          // 分析云前端统一用 text/plain 提交 JSON 串；用 application/json 服务端会反序列化失败（NPE）
          ...(body !== undefined ? { 'Content-Type': 'text/plain;charset=UTF-8' } : {}),
          'X-Requested-With': 'XMLHttpRequest',
          ...headers,
        },
        body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
        signal: ac.signal,
        redirect: 'manual',
      });
    } catch (e) {
      clearTimeout(timer);
      if (e.name === 'AbortError') {
        throw new ApiError(`请求超时（${timeout || this.timeout}ms）：${path}`, { path });
      }
      throw new ApiError(`网络不可达：${e.message}（${this.baseUrl}）`, { path });
    }
    clearTimeout(timer);

    const text = await res.text();

    if (res.status === 401) {
      throw new AuthError('会话失效或未登录（HTTP 401），请重新获取 SHAREJSESSIONID', { status: 401, path });
    }
    if (res.status === 403) {
      throw new AuthError('无权限（HTTP 403）', { status: 403, path });
    }
    if (!res.ok) {
      throw new ApiError(`HTTP ${res.status}：${path}`, { status: res.status, path, raw: text.slice(0, 800) });
    }

    let json;
    try {
      json = text ? JSON.parse(text) : {};
    } catch {
      throw new ApiError(`响应不是 JSON：${path}`, { status: res.status, path, raw: text.slice(0, 400) });
    }

    // 分析云统一返回体：{result:0, data} / {success:false, message} / {code:500}
    if (json && typeof json === 'object') {
      if (json.result !== undefined && json.result !== 0) {
        throw new ApiError(json.detail || '接口返回失败', { status: res.status, code: json.result, path, raw: text.slice(0, 500) });
      }
      if (json.success === false) {
        throw new ApiError(json.message || '接口返回失败', { status: json.code || res.status, code: json.code, path, raw: text.slice(0, 500) });
      }
    }
    return json;
  }

  get(path, opts) {
    return this.raw('GET', path, opts);
  }
  post(path, body, opts) {
    return this.raw('POST', path, { ...opts, body });
  }

  // ---------- 会话 ----------

  /** 当前登录用户；失败抛 AuthError */
  async whoami() {
    const j = await this.get('/bq_self/dt/login/userLoginInfo');
    return j.userInfo || j.data || j;
  }

  async health() {
    const [ver, me] = await Promise.all([
      this.get('/bq_self/servermanager/version').catch((e) => ({ error: e.message })),
      this.whoami(),
    ]);
    return {
      baseUrl: this.baseUrl,
      version: ver?.data?.version || null,
      user: { uid: me.userUid, name: me.userName, caption: me.userCaption, roles: me.userRole },
    };
  }

  // ---------- 目录 / 实体 ----------

  /**
   * 拉取故事板目录树
   * @param {string} types 逗号分隔，默认 '1003,2003'
   */
  async tree(types = '1003,2003') {
    const j = await this.get(`/bq_self/dt/entitymgr/loadtree/${types}`);
    return j.data || {};
  }

  /** 扁平化目录树 */
  async flatTree(types = '1003,2003') {
    const data = await this.tree(types);
    const out = [];
    for (const [bucket, nodes] of Object.entries(data)) {
      for (const n of nodes || []) out.push({ ...n, bucket });
    }
    return out;
  }

  createNode(type, payload) {
    return this.post(`/bq_self/dt/entitymgr/create/${type}`, payload);
  }

  renameNode(type, uid, name) {
    return this.post(`/bq_self/dt/entitymgr/rename/${type}`, { type, uid, name });
  }

  deleteNode(type, uid) {
    return this.get(`/bq_self/dt/entitymgr/delete/${type}/${uid}`);
  }

  /** mode: 'move' | 'copy' */
  transferNode(mode, type, uid, targetUid) {
    const seg = mode === 'copy' ? 'copyto' : 'moveto';
    return this.get(`/bq_self/dt/entitymgr/${seg}/${type}/${uid}/${targetUid}`);
  }

  reorder(payload) {
    return this.post('/bq_self/dt/entitymgr/reorder', payload);
  }

  setShowInWeb(type, uid, flag) {
    return this.get(`/bq_self/dt/entitymgr/updateshowinweb/${type}/${uid}/${flag ? 1 : 0}`);
  }

  // ---------- 故事板 ----------

  /** 读取故事板完整模型 */
  async storyGet(uid) {
    const j = await this.get(`/bq_self/ds/story/get/${uid}`);
    if (!j.data) throw new ApiError(`故事板不存在或无权访问：${uid}`);
    return j.data;
  }

  /** 保存故事板（整块覆盖） */
  storySave(model) {
    const payload = {
      ...model,
      delDataviewUids: model.delDataviewUids || [],
      delNoDataviewUids: model.delNoDataviewUids || [],
    };
    delete payload.wareroomObjs;
    return this.post('/bq_self/ds/story/save', payload);
  }

  /** 新建故事板：返回 uid */
  async storyCreate({ name, puid, type = 60 }) {
    const pageProperty = JSON.stringify({
      pageSet: { type: 'default', width: 1366, height: 768, subType: null, marginSpace: 0 },
      storyScreen: { width: 1366, height: 768 },
      autoRefresh: { enabled: false, time: 5, unit: 0 },
    });
    const model = {
      version: 2,
      name,
      puid,
      type,
      pageProperty,
      dashboardObjs: [
        {
          dataviewObjs: [],
          filterDataObjs: [],
          filterDataViewObjs: [],
          iframeDataViewObjs: [],
          imageDataViewObjs: [],
          textDataViewObjs: [],
          tabDataViewObjs: [],
          name: '页面1',
          uid: null,
        },
      ],
      allFilterItemMap: {},
      filterItemMap: null,
      filters: [],
      imageData: null,
      imageUrl: null,
      uid: null,
      titlePage: JSON.stringify({ coverType: 'defCover', imgSrc_viz: '', imgSrc_upload: '', imgSrc_default: 1, imgSrc_uid: '' }),
    };
    const j = await this.post('/bq_self/ds/story/save', model);
    const uid = j?.data?.uid || j?.data;
    if (!uid) throw new ApiError('新建故事板未返回 uid', { raw: JSON.stringify(j).slice(0, 300) });
    return uid;
  }

  /** 执行图表取数（用于校验配置是否正确） */
  dataviewExec(payload) {
    return this.post('/bq_self/dashboard/dataview/exec', payload);
  }
}

module.exports = { ACClient, ApiError, AuthError, DEFAULT_BASE };
