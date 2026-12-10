'use client';

import { createClient } from '@/lib/supabase';

const DEFAULT_CLASS = 'text-xs font-bold text-[#9ca3af] hover:text-white transition-colors cursor-pointer uppercase tracking-widest';

export default function SignOutButton({ className = DEFAULT_CLASS }: { className?: string }) {
  const supabase = createClient();

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    window.location.href = '/';
  };

  return (
    <button
      onClick={handleSignOut}
      className={`${className} cursor-pointer`}
    >
      Sign Out
    </button>
  );
}
