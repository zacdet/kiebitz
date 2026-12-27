/**
 * Whether this is the website. Otherwise it is the Mac app, which brings all its files along and
 * takes care of progress itself. Whatever is only for one of the two asks here.
 */
export const isWebsite = location.protocol.startsWith('http');
