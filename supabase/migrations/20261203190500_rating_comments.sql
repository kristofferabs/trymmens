create table if not exists public.rating_comments (
  party_id uuid not null references public.parties(id) on delete cascade,
  score smallint not null check (score between 0 and 10),
  voting_comment text not null check (char_length(voting_comment) between 1 and 160),
  scoring_comment text not null check (char_length(scoring_comment) between 1 and 160),
  updated_at timestamptz not null default now(),
  primary key (party_id, score)
);

alter table public.rating_comments enable row level security;
revoke all on public.rating_comments from anon, authenticated;

create or replace function public.seed_rating_comments(p_party_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.rating_comments (party_id, score, voting_comment, scoring_comment)
  select
    p_party_id,
    score.value,
    case score.value
    when 0 then 'Okei… dette vart litt for mørkt ved peisen.'
    when 1 then 'Dette prøver vi ikkje ein gong å forklare.'
    when 2 then 'Godt forsøk, men julestemninga tok fri.'
    when 3 then 'Nesten i form – berre nokre høgder frå.'
    when 4 then 'Dette hadde kanskje trengt ein rask skitur.'
    when 5 then 'Reint midt på treet. Kosleg og heilt greitt.'
    when 6 then 'No byrjar det å lukte gløgg og applaus.'
    when 7 then 'Gjeer du det altså?'
    when 8 then 'Likar du med eller utan sånn profil?'
    when 9 then 'Her snakkar vi ekte påskehare på ski-nivå!'
    when 10 then 'Full glans – dette går rett inn i skihistoria!'
    end,
    case score.value
    when 0 then 'Ikke i mål denne gongen.'
    when 1 then 'På vei frå lobbyen.'
    when 2 then 'Behov for litt meir varme frå peisen.'
    when 3 then 'Litt ampert, men med potensial.'
    when 4 then 'Mild cabin-energy.'
    when 5 then 'Stabilt og kosleg midtpunkt.'
    when 6 then 'God partyfart.'
    when 7 then 'Sterk julestemning.'
    when 8 then 'Svært sterk kandidat.'
    when 9 then 'Publikumsfavorittnivå.'
    when 10 then 'Full pott – legendarisk!'
    end
  from generate_series(0, 10) score(value)
  on conflict (party_id, score) do nothing;
end;
$$;

select public.seed_rating_comments(party.id)
from public.parties party;

create or replace function public.seed_rating_comments_for_new_party()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.seed_rating_comments(new.id);
  return new;
end;
$$;

create trigger parties_seed_rating_comments
  after insert on public.parties
  for each row
  execute function public.seed_rating_comments_for_new_party();

revoke all on function public.seed_rating_comments(uuid) from public, anon, authenticated;
revoke all on function public.seed_rating_comments_for_new_party() from public, anon, authenticated;

create or replace function public.get_rating_comments(p_slug text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_party_id uuid;
begin
  select participant.party_id into v_party_id
  from public.participants participant
  join public.parties party on party.id = participant.party_id
  where participant.id = auth.uid()
    and party.slug = lower(trim(p_slug));

  if v_party_id is null then
    raise exception 'Join the party before viewing score comments';
  end if;

  return coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'score', comment.score,
        'votingComment', comment.voting_comment,
        'scoringComment', comment.scoring_comment
      )
      order by comment.score
    )
    from public.rating_comments comment
    where comment.party_id = v_party_id
  ), '[]'::jsonb);
end;
$$;

create or replace function public.admin_get_rating_comments(
  p_slug text,
  p_secret text
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_party public.parties%rowtype;
begin
  select * into v_party
  from public.parties
  where slug = lower(trim(p_slug));

  if v_party.id is null
     or crypt(p_secret, v_party.organizer_password_hash) <> v_party.organizer_password_hash then
    raise exception 'Incorrect organizer password';
  end if;

  return coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'score', comment.score,
        'votingComment', comment.voting_comment,
        'scoringComment', comment.scoring_comment
      )
      order by comment.score
    )
    from public.rating_comments comment
    where comment.party_id = v_party.id
  ), '[]'::jsonb);
end;
$$;

create or replace function public.admin_save_rating_comment(
  p_slug text,
  p_secret text,
  p_score smallint,
  p_voting_comment text,
  p_scoring_comment text
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_party public.parties%rowtype;
begin
  select * into v_party
  from public.parties
  where slug = lower(trim(p_slug))
  for update;

  if v_party.id is null
     or crypt(p_secret, v_party.organizer_password_hash) <> v_party.organizer_password_hash then
    raise exception 'Incorrect organizer password';
  end if;
  if p_score is null or p_score not between 0 and 10 then
    raise exception 'Comment score must be a whole number from 0 to 10';
  end if;
  if char_length(trim(p_voting_comment)) not between 1 and 160
     or char_length(trim(p_scoring_comment)) not between 1 and 160 then
    raise exception 'Both comments must be between 1 and 160 characters';
  end if;

  insert into public.rating_comments (
    party_id,
    score,
    voting_comment,
    scoring_comment,
    updated_at
  )
  values (
    v_party.id,
    p_score,
    trim(p_voting_comment),
    trim(p_scoring_comment),
    now()
  )
  on conflict (party_id, score) do update
  set voting_comment = excluded.voting_comment,
      scoring_comment = excluded.scoring_comment,
      updated_at = excluded.updated_at;

  return public.admin_get_rating_comments(p_slug, p_secret);
end;
$$;

revoke all on function public.get_rating_comments(text) from public, anon, authenticated;
revoke all on function public.admin_get_rating_comments(text, text) from public, anon, authenticated;
revoke all on function public.admin_save_rating_comment(text, text, smallint, text, text) from public, anon, authenticated;

grant execute on function public.get_rating_comments(text) to anon, authenticated;
grant execute on function public.admin_get_rating_comments(text, text) to anon, authenticated;
grant execute on function public.admin_save_rating_comment(text, text, smallint, text, text) to anon, authenticated;
