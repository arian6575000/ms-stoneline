// ====== PER-APP LICENSE SETTINGS ======
// PROJECT_CODE: same code as in the License Generator "Projects" list.
// PUBLIC_KEY_HEX: the Ed25519 PUBLIC key (64 hex chars) of the "ms-stoneline" project. Never put a private key here.
// Until a real key is pasted below, the app shows a "license not configured" screen (it never opens unlicensed).
export const PROJECT_CODE = "ms-stoneline";
export const PUBLIC_KEY_HEX = "777068ca58ec58d425fca927f62892887765a73a10fb8b924bca0b1eecb75fe6";
// =======================================
// DEVICE_PREFIX: app name at the start of the Device ID ("MSStoneLine-87A9-F285-E2DF"); unique per app so licenses never cross apps.
export const DEVICE_PREFIX = "MSStoneLine";
// New app: there are no legacy 20-hex IDs to accept.
export const ACCEPT_LEGACY_DEVICE_ID = false;
export const KEY_CONFIGURED = /^[0-9a-fA-F]{64}$/.test(PUBLIC_KEY_HEX);
