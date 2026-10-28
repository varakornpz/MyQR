// Not configurable through request data or editable application settings.
export const OWNER_EMAIL = 'varakorn2324@gmail.com';
export const isAdmin = (email: string) => email.trim().toLowerCase() === OWNER_EMAIL;
