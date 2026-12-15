const { HttpError } = require('../errors');

const USER_ID_RE = /^[a-zA-Z0-9_-]{8,64}$/;

/**
 * Lightweight anonymous identity: the client generates a random id and sends it in the
 * `X-User-Id` header. Validated here so it is safe to use as a Mongo filter value.
 * (Swap for real auth/JWT later — routes only read `req.userId`.)
 */
function requireUser(req, _res, next) {
  const id = req.get('x-user-id');
  if (!id || !USER_ID_RE.test(id)) return next(new HttpError(400, 'Missing or invalid X-User-Id header'));
  req.userId = id;
  next();
}

module.exports = { requireUser };
