import { useEffect, useState } from 'react';
import { supabase } from './supabaseClient';
import { api } from './backend';

// Is the signed-in person a team member on someone else's account?
// { role: 'manager'|'viewer', owner_name } or null. Asked once per login.
let cache = { userId: null, promise: null };

export function teamMemberFor() {
  return supabase.auth.getSession().then(({ data: { session } }) => {
    if (!session) return null;
    if (cache.userId !== session.user.id || !cache.promise) {
      cache = {
        userId: session.user.id,
        promise: api('/api/team/me').then((d) => d.member || null).catch(() => null),
      };
    }
    return cache.promise;
  });
}

export function useTeamMember() {
  const [member, setMember] = useState(undefined); // undefined while loading
  useEffect(() => {
    let alive = true;
    teamMemberFor().then((m) => { if (alive) setMember(m); });
    return () => { alive = false; };
  }, []);
  return member;
}
