-- Each feature shows an icon in the dashboard. The app picks from a fixed list; the DB only bounds the length.
alter table public.features
  add column icon text not null default 'toggle' check (char_length(icon) between 1 and 32);

grant insert (icon) on public.features to authenticated;
grant update (icon) on public.features to authenticated;
