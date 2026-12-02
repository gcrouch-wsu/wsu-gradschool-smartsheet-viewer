import { OKTA_LOGOUT_PATH } from "@/lib/okta/config";

/**
 * Full document load into the logout route. The browser has to follow that
 * response to Okta, which a client-side router transition does not do.
 */
export function navigateToLogout(nextPath = "/") {
  const destination = new URL(OKTA_LOGOUT_PATH, window.location.origin);
  destination.searchParams.set("next", nextPath);
  window.location.assign(destination.href);
}
