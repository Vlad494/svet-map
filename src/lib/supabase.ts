import { createClient } from '@supabase/supabase-js';

export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
    },
  },
);

/**
 * Возвращает текущего пользователя.
 * Если его нет — создаёт анонимного.
 */
export async function ensureAnonUser() {
  const { data: { session } } = await supabase.auth.getSession();
  if (session?.user) return session.user;

  const { data, error } = await supabase.auth.signInAnonymously();
  if (error) throw error;

  // Если пользователь по какой-то причине не создался — выбрасываем ошибку
  if (!data.user) throw new Error("Не удалось создать анонимного пользователя");

  return data.user;
}