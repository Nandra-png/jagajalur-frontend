// The home page is the decision board: it is the first screen a gate manager needs.
// Rendering it directly avoids the meta-refresh detour that a redirect thrown inside
// a Suspense boundary produces. The board sends a visitor without a session to
// /masuk, so this stays correct for both cases.
export { default, metadata } from "./papan/page";