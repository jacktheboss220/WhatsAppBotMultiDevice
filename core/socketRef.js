let _sock = null;
let _cache = null;

export const setSock = (sock, cache) => {
  _sock = sock;
  _cache = cache;
};
export const getSock = () => _sock;
export const getCache = () => _cache;
