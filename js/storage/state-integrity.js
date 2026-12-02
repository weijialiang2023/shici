/* Deterministic integrity helpers for the existing plain V3 state shape. */
(function (global) {
  'use strict';

  function isOmittedInObject(value) {
    return value === undefined || typeof value === 'function' || typeof value === 'symbol';
  }

  function serializeNode(value, omitIntegrityKey) {
    if (value === null || typeof value !== 'object') {
      const json = JSON.stringify(value);
      return json === undefined ? 'null' : json;
    }
    if (typeof value.toJSON === 'function') {
      return serializeNode(value.toJSON(), omitIntegrityKey);
    }
    if (Array.isArray(value)) {
      const items = new Array(value.length);
      for (let i = 0; i < value.length; i += 1) {
        const item = value[i];
        items[i] = isOmittedInObject(item) ? 'null' : serializeNode(item, false);
      }
      return '[' + items.join(',') + ']';
    }
    const keys = Object.keys(value).sort();
    const parts = [];
    for (let i = 0; i < keys.length; i += 1) {
      const key = keys[i];
      if (omitIntegrityKey && key === 'integrity') continue;
      const prop = value[key];
      if (isOmittedInObject(prop)) continue;
      const childOmit = omitIntegrityKey === 'root' && key === 'meta';
      parts.push(JSON.stringify(key) + ':' + serializeNode(prop, childOmit));
    }
    return '{' + parts.join(',') + '}';
  }

  function stableStringify(value, omitMetaIntegrity) {
    return serializeNode(value, omitMetaIntegrity ? 'root' : false);
  }

  function checksum(value, omitMetaIntegrity) {
    const text = typeof value === 'string' ? value : stableStringify(value, omitMetaIntegrity);
    let hash = 2166136261;
    for (let index = 0; index < text.length; index += 1) {
      hash ^= text.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }
    return ('00000000' + (hash >>> 0).toString(16)).slice(-8);
  }

  function payload(state) {
    const copy = JSON.parse(JSON.stringify(state || {}));
    if (copy.meta && typeof copy.meta === 'object') delete copy.meta.integrity;
    return copy;
  }

  function attach(state) {
    if (!state || typeof state !== 'object') return '';
    state.meta = state.meta && typeof state.meta === 'object' ? state.meta : {};
    state.meta.integrity = checksum(state, true);
    return state.meta.integrity;
  }

  function verify(state) {
    if (!state || typeof state !== 'object' || !state.meta || !state.meta.integrity) {
      return { status: 'unsigned', expected: null, actual: null };
    }
    const actual = checksum(state, true);
    return {
      status: actual === state.meta.integrity ? 'valid' : 'mismatch',
      expected: state.meta.integrity,
      actual: actual
    };
  }

  global.ShiciModules = global.ShiciModules || {};
  global.ShiciModules.StateIntegrity = {
    stableStringify: stableStringify,
    checksum: checksum,
    payload: payload,
    attach: attach,
    verify: verify
  };
})(typeof window !== 'undefined' ? window : globalThis);
