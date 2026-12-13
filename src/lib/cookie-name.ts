/**
 * Session cookie name, shared by the code that sets it and the code that reads it.
 *
 * In production the __Host- prefix is used, which browsers only accept with
 * Secure and no Domain, so a sibling subdomain cannot overwrite the session.
 * In development the plain name keeps http://localhost working.
 */
export const SESSION_COOKIE_NAME =
  process.env.NODE_ENV === "production" ? "__Host-jj_session" : "jj_session";

/** Name the API uses for its own sealed cookie. */
export const API_COOKIE = "jj_session";