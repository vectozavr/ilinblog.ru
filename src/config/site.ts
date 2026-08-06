const configuredMainSiteUrl = import.meta.env.PUBLIC_MAIN_SITE_URL || 'https://ivanilin.org';

export const mainSiteUrl = new URL('/', configuredMainSiteUrl);
