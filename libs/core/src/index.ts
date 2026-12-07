export { LoaderService } from './lib/services/loader.service';
export { CacheService } from './lib/services/cache.service';
export {
    EfToastService,
    /** @deprecated alias of EfToastService — kept for v1 imports. */
    ToastService,
} from './lib/services/toast.service';
export type {
    EfToast,
    EfToastAction,
    EfToastOptions,
    EfToastSeverity,
} from './lib/services/toast.service';
export { ConfirmDialogService } from './lib/services/confirm-dialog.service';
export type {
    EfConfirmOptions,
    EfConfirmIntent,
} from './lib/services/confirm-dialog.service';
export { screenGuard, hasScreenPermission } from './lib/guards/screen.guard';
export type { ScreenGuardConfig } from './lib/guards/screen.guard';

// Server errors
export { isServerReported, extractProblem, EF_SERVER_REPORTED_STATUSES } from './lib/errors/server-error';
export { EfETagInterceptor, EfETagStore } from './lib/http/ef-etag.interceptor';
export type { EfProblem } from './lib/errors/server-error';

// Theme
export { EfThemeConfigService } from './lib/theme/ef-theme-config.service';
export { EfTheme, EfComptoirTheme } from './lib/theme/ef-theme';
export { PRIMENG_EN_LOCALE } from './lib/theme/locales/primeng-en';
export { PRIMENG_FR_LOCALE } from './lib/theme/locales/primeng-fr';
export { PRIMENG_AR_LOCALE } from './lib/theme/locales/primeng-ar';
export type { AppState } from './lib/theme/app-state';
export { DEFAULT_APP_STATE } from './lib/theme/app-state';

// Modules
export { EF_MODULES, EF_MODULES_TOKEN } from './lib/modules/ef-module-registry';
export type { EfModule, EfModuleId, EfNavSection, EfNavItem, EfNavAction } from './lib/modules/ef-module-registry';
export { EfActiveModuleService } from './lib/modules/ef-active-module.service';

// Responsive
export { EfViewportService } from './lib/responsive/ef-viewport.service';
export type { EfViewport } from './lib/responsive/ef-viewport.service';

// Auth
export { EfPermissionService } from './lib/auth/ef-permission.service';
export type { EfModulePermission, EfPermissionLevel } from './lib/auth/ef-permission.service';
export { EF_SESSION } from './lib/auth/ef-session.token';
export {
    EfSessionIdleService,
    EF_SESSION_IDLE_CONFIG,
    EF_SESSION_IDLE_DEFAULTS,
} from './lib/auth/ef-session-idle.service';
export type { EfSessionIdleConfig } from './lib/auth/ef-session-idle.service';
export { EF_BUILD_INFO } from './lib/build/ef-build-info.token';
export {
    EfVersionedTranslateLoader,
    provideEfTranslateLoader,
    EF_TRANSLATE_LOADER_CONFIG,
} from './lib/i18n/ef-versioned-translate-loader';
export type { EfVersionedTranslateLoaderConfig } from './lib/i18n/ef-versioned-translate-loader';
export type { EfBuildInfo, EfBuildPackage } from './lib/build/ef-build-info.token';
export type { EfSession } from './lib/auth/ef-session.token';

// Shortcuts
export { EfShortcutService } from './lib/shortcuts/ef-shortcut.service';
export { formatShortcut, isMacPlatform } from './lib/shortcuts/format-shortcut';
export type { EfShortcut, EfShortcutGroup } from './lib/shortcuts/ef-shortcut.types';

// Preferences
export {
    EF_PREFERENCE_STORE,
    EF_SIDE_COLLAPSED_KEY,
    LocalStoragePreferenceStore,
    efPrefKey,
    EF_TABLE_PREFS_PREFIX,
    efTablePrefsKey,
} from './lib/preferences/ef-preference-store';
export type { EfPreferenceStore } from './lib/preferences/ef-preference-store';

// Content cultures
export {
    EF_CONTENT_CULTURES,
    EF_DEFAULT_CONTENT_CULTURES,
    cleanLocalizedText,
} from './lib/i18n/ef-content-cultures';
export type { EfCulture, EfContentCultures } from './lib/i18n/ef-content-cultures';

// Business time zone (the shop's calendar day, not the browser's)
export {
    EF_BUSINESS_TIME_ZONE,
    businessToday,
    businessDaysAgo,
    toUtcDay,
    formatBusinessInstant,
} from './lib/time/ef-business-time';
export type { BusinessInstantOptions } from './lib/time/ef-business-time';
