-- 009f: Katılımcı ekranı her yenilemede iki ayrı RPC yerine tek RPC çağırır.
-- Ölçüm: Supabase Free örneğinde darboğaz veritabanı değil, istek başına PostgREST yükü
-- (bağlantılar "idle in transaction / ClientRead" durumunda PostgREST'i bekliyor).
-- Bu nedenle istek sayısını yarıya indirmek, aynı veriyi tek işlemde döndürmek hedeflenir.
-- Ayrıca sinyal sıklığı üst sınırı 2 sn'den 3 sn'ye çıkarılır (yenileme dalgalarının sıklığı azalır).

create or replace function public.get_screen_state(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare v_org jsonb; v_ps jsonb;
begin
  v_org := get_org_state(p_token);          -- hata olursa aynen yükselir (istemci eski davranışı korur)
  begin
    v_ps := get_participant_state(p_token);
  exception when others then
    v_ps := null;                            -- eski istemci de bu çağrının hatasını yok sayıyordu
  end;
  return jsonb_build_object('org', v_org, 'ps', v_ps);
end $$;

revoke all on function public.get_screen_state(text) from public;
grant execute on function public.get_screen_state(text) to anon, authenticated;

do $$
declare d text;
begin
  d := pg_get_functiondef('public.kz_bump(uuid)'::regprocedure);
  if position($q$interval '2 seconds'$q$ in d) = 0 then raise exception 'kz_bump: hedef metin bulunamadı'; end if;
  execute replace(d, $q$interval '2 seconds'$q$, $q$interval '3 seconds'$q$);
  d := pg_get_functiondef('public.kz_flush_due(uuid)'::regprocedure);
  if position($q$interval '2 seconds'$q$ in d) = 0 then raise exception 'kz_flush_due: hedef metin bulunamadı'; end if;
  execute replace(d, $q$interval '2 seconds'$q$, $q$interval '3 seconds'$q$);
end $$;
