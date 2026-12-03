delete from public.ratings;

alter table public.ratings
  drop column if exists funny,
  drop column if exists creative,
  drop column if exists christmas,
  add column if not exists score numeric(3, 1);

alter table public.ratings
  alter column score set not null,
  add constraint ratings_score_steps
    check (
      score >= 0
      and score <= 10
      and (
        score = trunc(score)
        or (score >= 8 and score = round(score, 1))
      )
    );

alter table public.parties
  add column if not exists mode text not null default 'async',
  add column if not exists active_clip_id uuid references public.clips(id) on delete set null,
  add column if not exists showroom_voting_open boolean not null default false,
  add column if not exists scores_revealed boolean not null default false;

alter table public.parties
  add constraint parties_mode_valid check (mode in ('async', 'showroom'));

create or replace function public.private_party_state(p_party_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_result jsonb;
begin
  select jsonb_build_object(
    'party', jsonb_build_object(
      'id', p.id,
      'slug', p.slug,
      'name', p.name,
      'votingOpen', p.voting_open,
      'revealAt', p.reveal_at,
      'revealed', p.reveal_at is null or p.reveal_at <= now(),
      'mode', p.mode,
      'activeClipId', p.active_clip_id,
      'showroomVotingOpen', p.showroom_voting_open,
      'scoresRevealed', p.scores_revealed
    ),
    'clips', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', visible.id,
          'title', visible.title,
          'youtubeId', visible.youtube_id,
          'position', visible.position,
          'voteCount', visible.vote_count,
          'score', case when p.scores_revealed then visible.score else null end,
          'isTopTen', visible.is_top_ten,
          'myRating', visible.my_rating,
          'isPublic', true,
          'publishedAt', visible.published_at,
          'submitterName', visible.submitter_name,
          'submittedByParticipant', visible.submitted_by is not null,
          'isMine', visible.submitted_by = auth.uid()
        )
        order by visible.position
      )
      from (
        select
          clip.id,
          clip.title,
          clip.youtube_id,
          clip.position,
          clip.published_at,
          clip.submitter_name,
          clip.submitted_by,
          count(rating.participant_id)::integer as vote_count,
          case
            when count(rating.participant_id) = 0 then null
            else round(avg(rating.score), 1)
          end as score,
          case
            when count(rating.participant_id) = 0 then false
            else dense_rank() over (order by avg(rating.score) desc) <= 10
          end as is_top_ten,
          (
            select mine.score
            from public.ratings mine
            where mine.clip_id = clip.id
              and mine.participant_id = auth.uid()
          ) as my_rating
        from public.clips clip
        left join public.ratings rating on rating.clip_id = clip.id
        where clip.party_id = p_party_id
          and clip.is_public
          and (p.reveal_at is null or p.reveal_at <= now())
        group by clip.id
      ) visible
    ), '[]'::jsonb),
    'mySubmissions', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', owned.id,
          'title', owned.title,
          'youtubeId', owned.youtube_id,
          'position', owned.position,
          'voteCount', owned.vote_count,
          'score', case when p.scores_revealed then owned.score else null end,
          'isTopTen', owned.is_top_ten,
          'myRating', null,
          'isPublic', owned.is_public,
          'publishedAt', owned.published_at,
          'submitterName', owned.submitter_name,
          'submittedByParticipant', true,
          'isMine', true
        )
        order by owned.created_at desc
      )
      from (
        select
          clip.id,
          clip.title,
          clip.youtube_id,
          clip.position,
          clip.is_public,
          clip.published_at,
          clip.submitter_name,
          clip.created_at,
          count(rating.participant_id)::integer as vote_count,
          case
            when count(rating.participant_id) = 0 then null
            else round(avg(rating.score), 1)
          end as score,
          false as is_top_ten
        from public.clips clip
        left join public.ratings rating on rating.clip_id = clip.id
        where clip.party_id = p_party_id
          and clip.submitted_by = auth.uid()
        group by clip.id
      ) owned
    ), '[]'::jsonb),
    'publisherStats', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'name', publisher.name,
          'clipCount', publisher.clip_count
        )
        order by publisher.clip_count desc, publisher.name
      )
      from (
        select
          coalesce(nullif(trim(clip.submitter_name), ''), 'Anonymous guest') as name,
          count(*)::integer as clip_count
        from public.clips clip
        where clip.party_id = p_party_id
          and clip.submitted_by is not null
          and clip.is_public
        group by 1
      ) publisher
    ), '[]'::jsonb)
  )
  into v_result
  from public.parties p
  where p.id = p_party_id;

  return v_result;
end;
$$;

create or replace function public.admin_party_state(p_party_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_result jsonb;
begin
  select jsonb_build_object(
    'party', jsonb_build_object(
      'id', p.id,
      'slug', p.slug,
      'name', p.name,
      'votingOpen', p.voting_open,
      'revealAt', p.reveal_at,
      'revealed', p.reveal_at is null or p.reveal_at <= now(),
      'mode', p.mode,
      'activeClipId', p.active_clip_id,
      'showroomVotingOpen', p.showroom_voting_open,
      'scoresRevealed', p.scores_revealed
    ),
    'clips', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', managed.id,
          'title', managed.title,
          'youtubeId', managed.youtube_id,
          'position', managed.position,
          'voteCount', managed.vote_count,
          'score', managed.score,
          'isTopTen', managed.is_top_ten,
          'myRating', null,
          'isPublic', managed.is_public,
          'publishedAt', managed.published_at,
          'submitterName', managed.submitter_name,
          'submittedByParticipant', managed.submitted_by is not null,
          'isMine', false
        )
        order by managed.position
      )
      from (
        select
          clip.id,
          clip.title,
          clip.youtube_id,
          clip.position,
          clip.is_public,
          clip.published_at,
          clip.submitter_name,
          clip.submitted_by,
          count(rating.participant_id)::integer as vote_count,
          case
            when count(rating.participant_id) = 0 then null
            else round(avg(rating.score), 1)
          end as score,
          case
            when count(rating.participant_id) = 0 then false
            else dense_rank() over (order by avg(rating.score) desc) <= 10
          end as is_top_ten
        from public.clips clip
        left join public.ratings rating on rating.clip_id = clip.id
        where clip.party_id = p_party_id
        group by clip.id
      ) managed
    ), '[]'::jsonb),
    'mySubmissions', '[]'::jsonb,
    'publisherStats', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'name', publisher.name,
          'clipCount', publisher.clip_count
        )
        order by publisher.clip_count desc, publisher.name
      )
      from (
        select
          coalesce(nullif(trim(clip.submitter_name), ''), 'Anonymous guest') as name,
          count(*)::integer as clip_count
        from public.clips clip
        where clip.party_id = p_party_id
          and clip.submitted_by is not null
          and clip.is_public
        group by 1
      ) publisher
    ), '[]'::jsonb)
  )
  into v_result
  from public.parties p
  where p.id = p_party_id;

  return v_result;
end;
$$;

drop function if exists public.rate_clip(uuid, smallint, smallint, smallint);
drop function if exists public.save_my_clip(text, uuid, text, text, text);

create or replace function public.rate_clip(p_clip_id uuid, p_score numeric)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_party_id uuid;
begin
  if p_score is null
     or p_score < 0
     or p_score > 10
     or (
       p_score <> trunc(p_score)
       and (p_score < 8 or p_score <> round(p_score, 1))
     ) then
    raise exception 'Score must be 0–7 in whole numbers or 8.0–10.0 in tenths';
  end if;

  select clip.party_id into v_party_id
  from public.clips clip
  join public.participants participant on participant.party_id = clip.party_id
  join public.parties party on party.id = clip.party_id
  where clip.id = p_clip_id
    and participant.id = auth.uid()
    and clip.is_public
    and (party.reveal_at is null or party.reveal_at <= now())
    and party.voting_open
    and (
      party.mode = 'async'
      or (
        party.mode = 'showroom'
        and party.active_clip_id = clip.id
        and party.showroom_voting_open
      )
    );

  if v_party_id is null then
    raise exception 'Rating is not open for this clip right now';
  end if;

  insert into public.ratings (clip_id, participant_id, score, updated_at)
  values (p_clip_id, auth.uid(), p_score, now())
  on conflict (clip_id, participant_id) do update
  set score = excluded.score,
      updated_at = now();

  return public.private_party_state(v_party_id);
end;
$$;

create or replace function public.save_my_clip(
  p_slug text,
  p_clip_id uuid,
  p_title text,
  p_youtube_id text,
  p_submitter_name text default '',
  p_reset_ratings boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_party public.parties%rowtype;
  v_clip public.clips%rowtype;
  v_video_changed boolean;
begin
  select party.* into v_party
  from public.parties party
  join public.participants participant on participant.party_id = party.id
  where participant.id = auth.uid()
    and party.slug = lower(trim(p_slug))
  for update of party;

  if v_party.id is null then
    raise exception 'Join the party before adding a clip';
  end if;
  if coalesce(char_length(trim(p_title)), 0) not between 1 and 100 then
    raise exception 'Clip title must be between 1 and 100 characters';
  end if;
  if coalesce(p_youtube_id, '') !~ '^[A-Za-z0-9_-]{11}$' then
    raise exception 'Invalid YouTube video ID';
  end if;
  if char_length(trim(p_submitter_name)) > 40 then
    raise exception 'Nickname must be 40 characters or fewer';
  end if;

  if exists (
    select 1
    from public.clips duplicate
    where duplicate.party_id = v_party.id
      and duplicate.youtube_id = p_youtube_id
      and duplicate.id is distinct from p_clip_id
  ) then
    raise exception 'That YouTube video has already been added to this party';
  end if;

  if p_clip_id is null then
    insert into public.clips (
      party_id,
      submitted_by,
      submitter_name,
      title,
      youtube_id,
      position,
      is_public
    )
    select
      v_party.id,
      auth.uid(),
      nullif(trim(p_submitter_name), ''),
      trim(p_title),
      p_youtube_id,
      coalesce(max(position), 0) + 1,
      false
    from public.clips
    where party_id = v_party.id;
  else
    select * into v_clip
    from public.clips
    where id = p_clip_id
      and party_id = v_party.id
      and submitted_by = auth.uid()
    for update;

    if v_clip.id is null then
      raise exception 'You can only edit clips you submitted';
    end if;
    if v_party.scores_revealed then
      raise exception 'Contributor edits are locked after the final score reveal';
    end if;

    v_video_changed := v_clip.youtube_id <> p_youtube_id;
    if v_video_changed and exists (
      select 1 from public.ratings where clip_id = v_clip.id
    ) and not coalesce(p_reset_ratings, false) then
      raise exception 'Changing this published video requires resetting its scores';
    end if;

    if v_video_changed and coalesce(p_reset_ratings, false) then
      delete from public.ratings where clip_id = v_clip.id;
      update public.parties
      set scores_revealed = false, showroom_voting_open = false, updated_at = now()
      where id = v_party.id;
    end if;

    update public.clips
    set title = trim(p_title),
        youtube_id = p_youtube_id,
        submitter_name = nullif(trim(p_submitter_name), ''),
        updated_at = now()
    where id = p_clip_id;
  end if;

  return public.private_party_state(v_party.id);
end;
$$;

create or replace function public.set_my_clip_public(
  p_slug text,
  p_clip_id uuid,
  p_is_public boolean,
  p_submitter_name text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_party public.parties%rowtype;
  v_clip public.clips%rowtype;
begin
  select party.* into v_party
  from public.parties party
  join public.participants participant on participant.party_id = party.id
  where participant.id = auth.uid()
    and party.slug = lower(trim(p_slug))
  for update of party;

  select * into v_clip
  from public.clips
  where id = p_clip_id
    and party_id = v_party.id
    and submitted_by = auth.uid()
  for update;

  if v_clip.id is null then
    raise exception 'You can only publish clips you submitted';
  end if;
  if v_party.scores_revealed then
    raise exception 'Publication changes are locked after the final score reveal';
  end if;
  if not p_is_public and v_clip.is_public
     and v_party.reveal_at is not null
     and v_party.reveal_at <= now() then
    raise exception 'A live public clip can no longer be unpublished';
  end if;
  if char_length(trim(p_submitter_name)) > 40 then
    raise exception 'Nickname must be 40 characters or fewer';
  end if;

  update public.clips
  set is_public = p_is_public,
      submitter_name = nullif(trim(p_submitter_name), ''),
      published_at = case when p_is_public then coalesce(published_at, now()) else null end,
      updated_at = now()
  where id = p_clip_id;

  return public.private_party_state(v_party.id);
end;
$$;

create or replace function public.delete_my_clip(p_slug text, p_clip_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_party public.parties%rowtype;
  v_clip public.clips%rowtype;
begin
  select party.* into v_party
  from public.parties party
  join public.participants participant on participant.party_id = party.id
  where participant.id = auth.uid()
    and party.slug = lower(trim(p_slug))
  for update of party;

  select * into v_clip
  from public.clips
  where id = p_clip_id
    and party_id = v_party.id
    and submitted_by = auth.uid()
  for update;

  if v_clip.id is null then
    raise exception 'You can only delete clips you submitted';
  end if;
  if v_party.scores_revealed then
    raise exception 'Contributor deletions are locked after the final score reveal';
  end if;
  if v_clip.is_public and v_party.reveal_at is not null and v_party.reveal_at <= now() then
    raise exception 'A live public clip can only be removed by the organizer';
  end if;

  delete from public.clips where id = v_clip.id;
  return public.private_party_state(v_party.id);
end;
$$;

create or replace function public.admin_manage_party(
  p_slug text,
  p_secret text,
  p_action text,
  p_payload jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_party public.parties%rowtype;
  v_clip public.clips%rowtype;
  v_other_clip public.clips%rowtype;
  v_clip_id uuid;
  v_next_position integer;
  v_max_position integer;
  v_direction text;
begin
  select * into v_party
  from public.parties
  where slug = lower(trim(p_slug))
  for update;

  if v_party.id is null or crypt(p_secret, v_party.organizer_password_hash) <> v_party.organizer_password_hash then
    raise exception 'Incorrect organizer password';
  end if;

  case p_action
    when 'get_state' then
      null;
    when 'toggle_voting' then
      update public.parties
      set voting_open = not voting_open,
          showroom_voting_open = case when not voting_open then false else showroom_voting_open end,
          updated_at = now()
      where id = v_party.id;
    when 'set_scores_revealed' then
      update public.parties
      set scores_revealed = coalesce((p_payload ->> 'revealed')::boolean, false),
          voting_open = case
            when coalesce((p_payload ->> 'revealed')::boolean, false) then false
            else voting_open
          end,
          showroom_voting_open = case
            when coalesce((p_payload ->> 'revealed')::boolean, false) then false
            else showroom_voting_open
          end,
          updated_at = now()
      where id = v_party.id;
    when 'set_reveal_at' then
      if nullif(p_payload ->> 'revealAt', '') is null then
        update public.parties
        set reveal_at = null, updated_at = now()
        where id = v_party.id;
      else
        update public.parties
        set reveal_at = (p_payload ->> 'revealAt')::timestamptz,
            updated_at = now()
        where id = v_party.id;
      end if;
    when 'set_mode' then
      if coalesce(p_payload ->> 'mode', '') not in ('async', 'showroom') then
        raise exception 'Party mode must be async or showroom';
      end if;

      if p_payload ->> 'mode' = 'showroom' then
        select * into v_clip
        from public.clips
        where id = v_party.active_clip_id
          and party_id = v_party.id
          and is_public
        limit 1;

        if v_clip.id is null then
          select * into v_clip
          from public.clips
          where party_id = v_party.id
            and is_public
          order by position
          limit 1;
        end if;

        update public.parties
        set mode = 'showroom',
            active_clip_id = v_clip.id,
            showroom_voting_open = false,
            updated_at = now()
        where id = v_party.id;
      else
        update public.parties
        set mode = 'async',
            showroom_voting_open = false,
            updated_at = now()
        where id = v_party.id;
      end if;
    when 'activate_clip' then
      if v_party.mode <> 'showroom' then
        raise exception 'Switch the party to showroom mode first';
      end if;

      select * into v_clip
      from public.clips
      where id = nullif(p_payload ->> 'clipId', '')::uuid
        and party_id = v_party.id
        and is_public;

      if v_clip.id is null then
        raise exception 'Only a public clip can be activated in showroom mode';
      end if;

      update public.parties
      set active_clip_id = v_clip.id,
          showroom_voting_open = false,
          updated_at = now()
      where id = v_party.id;
    when 'open_showroom_rating' then
      if v_party.mode <> 'showroom'
         or not v_party.voting_open
         or not exists (
           select 1
           from public.clips clip
           where clip.id = v_party.active_clip_id
             and clip.party_id = v_party.id
             and clip.is_public
         )
         or (v_party.reveal_at is not null and v_party.reveal_at > now()) then
        raise exception 'The active clip is not ready for rating';
      end if;

      update public.parties
      set showroom_voting_open = true, updated_at = now()
      where id = v_party.id;
    when 'close_showroom_rating' then
      update public.parties
      set showroom_voting_open = false, updated_at = now()
      where id = v_party.id;
    when 'advance_showroom' then
      if v_party.mode <> 'showroom' then
        raise exception 'The party is not in showroom mode';
      end if;

      v_direction := coalesce(p_payload ->> 'direction', 'next');
      if v_direction not in ('next', 'previous') then
        raise exception 'Direction must be next or previous';
      end if;

      select * into v_clip
      from public.clips
      where id = v_party.active_clip_id
        and party_id = v_party.id;

      select * into v_other_clip
      from public.clips
      where party_id = v_party.id
        and is_public
        and (
          (v_direction = 'next' and position > coalesce(v_clip.position, 0))
          or (v_direction = 'previous' and position < coalesce(v_clip.position, 2147483647))
        )
      order by
        case when v_direction = 'next' then position end asc,
        case when v_direction = 'previous' then position end desc
      limit 1;

      update public.parties
      set active_clip_id = coalesce(v_other_clip.id, v_party.active_clip_id),
          showroom_voting_open = false,
          updated_at = now()
      where id = v_party.id;
    when 'reorder_clip' then
      v_clip_id := nullif(p_payload ->> 'clipId', '')::uuid;
      v_direction := coalesce(p_payload ->> 'direction', '');

      select * into v_clip
      from public.clips
      where id = v_clip_id and party_id = v_party.id and is_public
      for update;

      select * into v_other_clip
      from public.clips
      where party_id = v_party.id
        and is_public
        and (
          (v_direction = 'up' and position < v_clip.position)
          or (v_direction = 'down' and position > v_clip.position)
        )
      order by
        case when v_direction = 'up' then position end desc,
        case when v_direction = 'down' then position end asc
      limit 1
      for update;

      if v_clip.id is null or v_other_clip.id is null then
        raise exception 'Clip cannot move farther in that direction';
      end if;

      select coalesce(max(position), 0) + 1 into v_max_position
      from public.clips
      where party_id = v_party.id;

      v_next_position := v_other_clip.position;
      update public.clips set position = v_max_position where id = v_clip.id;
      update public.clips set position = v_clip.position where id = v_other_clip.id;
      update public.clips set position = v_next_position where id = v_clip.id;
    when 'reset_clip_ratings' then
      v_clip_id := nullif(p_payload ->> 'clipId', '')::uuid;
      if not exists (
        select 1 from public.clips
        where id = v_clip_id and party_id = v_party.id
      ) then
        raise exception 'Clip not found in this party';
      end if;

      delete from public.ratings where clip_id = v_clip_id;
      update public.clips set updated_at = now() where id = v_clip_id;
      update public.parties
      set scores_revealed = false,
          showroom_voting_open = case when active_clip_id = v_clip_id then false else showroom_voting_open end,
          updated_at = now()
      where id = v_party.id;
    when 'reset_all_ratings' then
      delete from public.ratings rating
      using public.clips clip
      where rating.clip_id = clip.id and clip.party_id = v_party.id;
      update public.parties
      set showroom_voting_open = false,
          scores_revealed = false,
          updated_at = now()
      where id = v_party.id;
      update public.clips set updated_at = now() where party_id = v_party.id;
    when 'save_clip' then
      v_clip_id := nullif(p_payload ->> 'id', '')::uuid;
      if coalesce(trim(p_payload ->> 'title'), '') = '' then
        raise exception 'Clip title is required';
      end if;
      if coalesce(p_payload ->> 'youtubeId', '') !~ '^[A-Za-z0-9_-]{11}$' then
        raise exception 'Invalid YouTube video ID';
      end if;
      if exists (
        select 1
        from public.clips duplicate
        where duplicate.party_id = v_party.id
          and duplicate.youtube_id = p_payload ->> 'youtubeId'
          and duplicate.id is distinct from v_clip_id
      ) then
        raise exception 'That YouTube video has already been added to this party';
      end if;

      if v_clip_id is not null then
        select * into v_clip
        from public.clips
        where id = v_clip_id and party_id = v_party.id
        for update;

        if v_clip.id is null then
          raise exception 'Clip not found in this party';
        end if;
        if v_clip.youtube_id <> p_payload ->> 'youtubeId'
           and exists (select 1 from public.ratings where clip_id = v_clip.id)
           and not coalesce((p_payload ->> 'resetRatings')::boolean, false) then
          raise exception 'Changing this video requires resetting its scores';
        end if;

        if v_clip.youtube_id <> p_payload ->> 'youtubeId'
           and coalesce((p_payload ->> 'resetRatings')::boolean, false) then
          delete from public.ratings where clip_id = v_clip.id;
          update public.parties
          set scores_revealed = false, showroom_voting_open = false, updated_at = now()
          where id = v_party.id;
        end if;

        update public.clips
        set title = trim(p_payload ->> 'title'),
            youtube_id = p_payload ->> 'youtubeId',
            position = coalesce((p_payload ->> 'position')::integer, position),
            submitter_name = nullif(trim(p_payload ->> 'submitterName'), ''),
            updated_at = now()
        where id = v_clip_id and party_id = v_party.id;
      else
        insert into public.clips (
          party_id,
          title,
          youtube_id,
          position,
          is_public,
          published_at
        )
        select
          v_party.id,
          trim(p_payload ->> 'title'),
          p_payload ->> 'youtubeId',
          coalesce(max(position), 0) + 1,
          true,
          now()
        from public.clips
        where party_id = v_party.id;
      end if;
    when 'delete_clip' then
      v_clip_id := nullif(p_payload ->> 'id', '')::uuid;
      delete from public.clips
      where id = v_clip_id
        and party_id = v_party.id;

      update public.parties
      set active_clip_id = null,
          showroom_voting_open = false,
          updated_at = now()
      where id = v_party.id
        and v_party.active_clip_id = v_clip_id;
    else
      raise exception 'Unknown organizer action';
  end case;

  return public.admin_party_state(v_party.id);
end;
$$;

revoke all on function public.rate_clip(uuid, numeric) from public, anon, authenticated;
revoke all on function public.save_my_clip(text, uuid, text, text, text, boolean) from public, anon, authenticated;
revoke all on function public.set_my_clip_public(text, uuid, boolean, text) from public, anon, authenticated;
revoke all on function public.delete_my_clip(text, uuid) from public, anon, authenticated;
revoke all on function public.admin_manage_party(text, text, text, jsonb) from public, anon, authenticated;

grant execute on function public.rate_clip(uuid, numeric) to anon, authenticated;
grant execute on function public.save_my_clip(text, uuid, text, text, text, boolean) to anon, authenticated;
grant execute on function public.set_my_clip_public(text, uuid, boolean, text) to anon, authenticated;
grant execute on function public.delete_my_clip(text, uuid) to anon, authenticated;
grant execute on function public.admin_manage_party(text, text, text, jsonb) to anon, authenticated;
