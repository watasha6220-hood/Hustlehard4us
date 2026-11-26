// Supabase app_metadata is server-controlled; user_metadata is not an authorization source.
export function isHH4USAdmin(user) {
  return user?.app_metadata?.hh4us_admin === true;
}
