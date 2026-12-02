<script>
  import { localize } from "../../../scripts/foundry/foundry-runtime.js";
  import SortSelect from "../shared/SortSelect.svelte";

  let { context, app, activeTab = "knowledge" } = $props();

  let selectedActorId = $state("");
  let selectedSkill = $state("");
  let commentDraft = $derived(context.commentDraft ?? "");

  const actorOptions = $derived(
    (context.research?.actors ?? []).map((actor) => ({ value: actor.id, label: actor.name })),
  );

  const skillOptions = $derived(context.research?.skills ?? []);

  $effect(() => {
    const actors = context.research?.actors ?? [];
    if (actors.length && !actors.some((actor) => actor.id === selectedActorId)) {
      selectedActorId = actors[0].id;
    }
  });

  $effect(() => {
    const skills = context.research?.skills ?? [];
    if (skills.length && !skills.some((skill) => skill.value === selectedSkill)) {
      selectedSkill = skills[0].value;
    }
  });

  function selectedChoiceValue(choices) {
    return String(choices?.find((choice) => choice.selected)?.value ?? choices?.[0]?.value ?? "");
  }

  function handleCommentInput(event) {
    commentDraft = event.currentTarget.value;
    app?.updateCommentDraft?.(commentDraft);
  }

  function handleCommentKeydown(event) {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      app?.submitComment?.();
    }
  }
</script>

{#if activeTab === "knowledge"}
  <div class="bj-rail-stack">
    {#if context.showRoster}
      <section class="bj-rail-card">
        <header class="bj-rail-head">
          <div>
            <h3>{localize("BESTIARY.Knowledge.PartyTitle")}</h3>
            <p>{localize("BESTIARY.Knowledge.PartyHint")}</p>
          </div>
        </header>

        <div class="bj-party-quick">
          {#each context.partyTierOptions ?? [] as opt (opt.value)}
            <button
              type="button"
              class="bj-pill-btn"
              data-action="setPartyTier"
              data-tier={opt.value}
              disabled={context.locked}
            >
              <i class={`fa-solid ${opt.icon}`} aria-hidden="true"></i>
              <span>{opt.label}</span>
            </button>
          {/each}
        </div>
      </section>

      <section class="bj-rail-card">
        <header class="bj-rail-head">
          <h3>{localize("BESTIARY.Knowledge.RosterTitle")}</h3>
          <button
            type="button"
            class="bj-ghost-danger-btn"
            data-action="resetTiers"
            disabled={context.locked}
          >
            <i class="fa-solid fa-rotate-left" aria-hidden="true"></i>
            <span>{localize("BESTIARY.Knowledge.Reset")}</span>
          </button>
        </header>

        {#if (context.knowledgeRoster ?? []).length}
          <ul class="bj-roster-list">
            {#each context.knowledgeRoster as user (user.id)}
              <li class="bj-roster-row">
                <img src={user.avatar} alt="" />
                <div class="bj-roster-copy">
                  <strong style:color={user.color}>{user.name}</strong>
                  <small>
                    {#if user.characterName}{user.characterName} · {/if}{user.sourceLabel}
                    {#if user.lastRollLabel} · {user.lastRollLabel}{/if}
                    {#if user.blocked} · {localize("BESTIARY.Knowledge.Blocked")}{/if}
                  </small>
                </div>
                <SortSelect
                  value={user.tier}
                  options={user.tierOptions}
                  disabled={context.locked}
                  ariaLabel={`${localize("BESTIARY.Knowledge.Column")}: ${user.name}`}
                  onChange={(nextVal) => app?.setUserKnowledgeTier?.(user.id, nextVal)}
                />
              </li>
            {/each}
          </ul>
        {:else}
          <p class="bj-rail-empty">{localize("BESTIARY.Knowledge.NoPlayers")}</p>
        {/if}
      </section>
    {:else}
      <section class="bj-rail-card">
        <header class="bj-rail-head">
          <div>
            <h3>{localize("BESTIARY.Knowledge.YourTitle")}</h3>
            <p>{context.tierBadge?.hint ?? ""}</p>
          </div>
        </header>

        {#if context.research?.enabled}
          {#if context.research.isMaxed}
            <p class="bj-rail-note is-positive">
              <i class="fa-solid fa-circle-check" aria-hidden="true"></i>
              <span>{localize("BESTIARY.Research.Complete")}</span>
            </p>
          {:else}
            <div class="bj-research-box">
              <p class="bj-research-target">
                {localize("BESTIARY.Research.Target")} <strong>{context.research.nextTierLabel}</strong> ·
                {localize("BESTIARY.Research.Dc")} <strong>{context.research.dc}</strong>
              </p>

              {#if actorOptions.length}
                <div class="bj-rail-field">
                  <span>{localize("BESTIARY.Research.Actor")}</span>
                  <SortSelect
                    bind:value={selectedActorId}
                    options={actorOptions}
                    align="left"
                    ariaLabel={localize("BESTIARY.Research.Actor")}
                  />
                </div>
              {/if}

              {#if context.research.skillHidden}
                <p class="bj-rail-note">
                  <i class="fa-solid fa-circle-question" aria-hidden="true"></i>
                  <span>{localize("BESTIARY.Research.SkillHidden")}</span>
                </p>
              {:else if skillOptions.length}
                <div class="bj-rail-field">
                  <span>{localize("BESTIARY.Research.Skill")}</span>
                  <SortSelect
                    bind:value={selectedSkill}
                    options={skillOptions}
                    align="left"
                    ariaLabel={localize("BESTIARY.Research.Skill")}
                  />
                </div>
              {/if}

              <!-- Hidden native inputs preserve BestiaryCreatureView's `.research-actor-select` / `.research-skill-select` selectors -->
              <input type="hidden" class="research-actor-select" value={selectedActorId} />
              <input type="hidden" class="research-skill-select" value={selectedSkill} />

              <button
                type="button"
                class="bj-primary-btn"
                data-action="runResearch"
                data-actor-id={selectedActorId}
                disabled={!context.research.canRoll}
              >
                <i class="fa-solid fa-dice-d20" aria-hidden="true"></i>
                <span>{localize("BESTIARY.Research.Roll")}</span>
              </button>

              {#if context.research.isPreview}
                <p class="bj-rail-note">
                  <i class="fa-solid fa-eye" aria-hidden="true"></i>
                  <span>{localize("BESTIARY.Research.PlayerRolls")}</span>
                </p>
              {/if}
              {#if context.research.noActors}
                <p class="bj-rail-note is-danger">
                  <i class="fa-solid fa-user-slash" aria-hidden="true"></i>
                  <span>{localize("BESTIARY.Research.NoActor")}</span>
                </p>
              {/if}
              {#if context.research.lastRoll}
                <p class="bj-rail-note">{context.research.lastRoll}</p>
              {/if}
              {#if context.research.blocked}
                <p class="bj-rail-note is-danger">
                  <i class="fa-solid fa-ban" aria-hidden="true"></i>
                  <span>{localize("BESTIARY.Research.Blocked")}</span>
                </p>
              {/if}
              {#if context.locked}
                <p class="bj-rail-note is-danger">
                  <i class="fa-solid fa-lock" aria-hidden="true"></i>
                  <span>{localize("BESTIARY.Lock.Blocked")}</span>
                </p>
              {/if}
            </div>
          {/if}
        {:else}
          <p class="bj-rail-note">{localize("BESTIARY.Research.Disabled")}</p>
        {/if}

        {#if context.shareEnabled}
          <button type="button" class="bj-pill-btn bj-wide-btn" data-action="shareCreature">
            <i class="fa-solid fa-share-nodes" aria-hidden="true"></i>
            <span>{localize("BESTIARY.Share.Button")}</span>
          </button>
        {/if}
      </section>
    {/if}
  </div>
{:else if activeTab === "comments"}
  <section class="bj-rail-card">
    <div
      class="comment-channel-tabs bj-channel-tabs"
      role="tablist"
      aria-label={localize("BESTIARY.Comments.Tab")}
    >
      {#each context.comments?.channels ?? [] as ch (ch.key)}
        {@const active = ch.key === context.commentChannel}
        <button
          type="button"
          role="tab"
          aria-selected={active ? "true" : "false"}
          tabindex={active ? 0 : -1}
          class={["bj-channel-btn", { "is-active": active }]}
          data-action="setCommentChannel"
          data-channel={ch.key}
          data-tooltip={ch.hint}
        >
          <i class={`fa-solid ${ch.icon}`} aria-hidden="true"></i>
          <span>{ch.label}</span>
          {#if ch.count}<em>{ch.count}</em>{/if}
        </button>
      {/each}
    </div>

    {#if context.activeChannelHint}
      <p class="bj-channel-hint">{context.activeChannelHint}</p>
    {/if}

    {#each context.comments?.channels ?? [] as ch (ch.key)}
      {#if ch.key === context.commentChannel}
        <div class="bj-comment-list">
          {#each ch.comments ?? [] as comment (comment.id)}
            <article
              class={[
                "bj-comment-item",
                {
                  "is-own": comment.isOwn,
                  "is-pinned": comment.pinned,
                  "is-editing": comment.id === context.editingCommentId,
                },
              ]}
              data-comment-id={comment.id}
              data-shared={String(comment.shared)}
              data-channel={comment.channel}
            >
              <header class="bj-comment-header">
                <img src={comment.authorAvatar} alt="" />
                <strong style:color={comment.authorColor}>{comment.authorName}</strong>
                <time>
                  {comment.createdLabel}{#if comment.editedLabel} · {localize("BESTIARY.Comments.Edited")}{/if}
                </time>
                {#if comment.pinned}
                  <i class="fa-solid fa-thumbtack bj-pin-flag" aria-hidden="true"></i>
                {/if}
              </header>

              <div class="bj-comment-text">{@html comment.html}</div>
              <span class="comment-raw-text" hidden>{comment.text}</span>

              <footer class="bj-comment-actions">
                {#if comment.canShare}
                  <button
                    type="button"
                    data-action="toggleCommentShared"
                    class={["bj-tiny-btn", { "is-active": comment.shared }]}
                  >
                    <i class={comment.shared ? "fa-solid fa-eye" : "fa-solid fa-eye-slash"} aria-hidden="true"></i>
                    <span>{comment.shareLabel}</span>
                  </button>
                {/if}
                {#if comment.canPin}
                  <button
                    type="button"
                    class="bj-tiny-icon-btn"
                    data-action="pinComment"
                    aria-label={localize("BESTIARY.Comments.Pin")}
                    data-tooltip={localize("BESTIARY.Comments.Pin")}
                  >
                    <i class="fa-solid fa-thumbtack" aria-hidden="true"></i>
                  </button>
                {/if}
                {#if comment.canEdit}
                  <button
                    type="button"
                    class="bj-tiny-icon-btn"
                    data-action="editComment"
                    aria-label={localize("BESTIARY.Comments.Edit")}
                    data-tooltip={localize("BESTIARY.Comments.Edit")}
                  >
                    <i class="fa-solid fa-pen" aria-hidden="true"></i>
                  </button>
                  <button
                    type="button"
                    class="bj-tiny-icon-btn is-danger"
                    data-action="deleteComment"
                    aria-label={localize("BESTIARY.Comments.Delete")}
                    data-tooltip={localize("BESTIARY.Comments.Delete")}
                  >
                    <i class="fa-solid fa-trash" aria-hidden="true"></i>
                  </button>
                {/if}
              </footer>
            </article>
          {:else}
            <p class="bj-rail-empty">{localize("BESTIARY.Comments.Empty")}</p>
          {/each}
        </div>

        {#if ch.canPost}
          <div class="bj-comment-composer">
            {#if context.isEditingComment}
              <p class="bj-editing-note">
                <i class="fa-solid fa-pen" aria-hidden="true"></i>
                <span>{localize("BESTIARY.Comments.Editing")}</span>
              </p>
            {/if}

            <textarea
              class="comment-composer-input"
              rows="3"
              value={commentDraft}
              oninput={handleCommentInput}
              onkeydown={handleCommentKeydown}
              placeholder={localize("BESTIARY.Comments.Placeholder")}
              aria-label={localize("BESTIARY.Comments.Placeholder")}
            ></textarea>

            <div class="bj-composer-actions">
              {#if context.isEditingComment}
                <button type="button" class="bj-pill-btn" data-action="cancelEdit">
                  <i class="fa-solid fa-xmark" aria-hidden="true"></i>
                  <span>{localize("BESTIARY.Comments.CancelEdit")}</span>
                </button>
              {:else if ch.key === "gm"}
                <label class="bj-share-check">
                  <input type="checkbox" class="comment-share-toggle" />
                  <span>{localize("BESTIARY.Comments.PostShared")}</span>
                </label>
              {/if}

              <button
                type="button"
                class="bj-primary-btn"
                data-action="submitComment"
                aria-busy={context.commentPending ? "true" : "false"}
                disabled={context.commentPending}
              >
                <i class="fa-solid fa-paper-plane" aria-hidden="true"></i>
                <span>
                  {context.editingCommentId
                    ? localize("BESTIARY.Comments.SaveEdit")
                    : localize("BESTIARY.Comments.Post")}
                </span>
              </button>
            </div>
          </div>
        {/if}
      {/if}
    {/each}

    {#if context.comments?.locked}
      <p class="bj-rail-note is-danger">
        <i class="fa-solid fa-lock" aria-hidden="true"></i>
        <span>{localize("BESTIARY.Lock.CommentsBlocked")}</span>
      </p>
    {/if}
  </section>
{:else if activeTab === "config" && context.isGM}
  <section class="bj-rail-card">
    <header class="bj-rail-head">
      <div>
        <h3>{localize("BESTIARY.Tier.EntryTitle")}</h3>
        <p>{localize("BESTIARY.Tier.EntryHint")}</p>
      </div>
      <button
        type="button"
        class="bj-ghost-danger-btn"
        data-action="resetBlockTiers"
        disabled={context.locked}
      >
        <i class="fa-solid fa-rotate-left" aria-hidden="true"></i>
        <span>{localize("BESTIARY.Tier.Reset")}</span>
      </button>
    </header>

    <div class="bj-tier-groups">
      {#each context.tierMatrix ?? [] as group (group.label)}
        <div class="bj-tier-group">
          <h4>
            <i class={`fa-solid ${group.icon}`} aria-hidden="true"></i>
            <span>{group.label}</span>
            {#if group.overrideCount}<em>{group.overrideCount}</em>{/if}
          </h4>

          <div class="bj-tier-rows">
            {#each group.blocks ?? [] as block (block.key)}
              <div
                class={[
                  "bj-tier-row",
                  {
                    "is-child": block.isChild,
                    "is-overridden": block.isOverridden,
                    "is-never": block.isNever,
                  },
                ]}
              >
                <div class="bj-tier-row-label">
                  <span>{block.label}</span>
                  {#if block.openedElsewhere}
                    <small>{block.openedElsewhere}</small>
                  {/if}
                </div>
                <SortSelect
                  value={selectedChoiceValue(block.choices)}
                  options={block.choices ?? []}
                  disabled={context.locked}
                  ariaLabel={block.label}
                  onChange={(nextVal) => app?.setBlockTier?.(block.key, nextVal)}
                />
              </div>
            {/each}
          </div>
        </div>
      {/each}
    </div>
  </section>
{/if}

<style>
  .bj-rail-stack {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .bj-rail-card {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 14px 16px;
    border: 1px solid var(--bj-hairline);
    border-radius: 12px;
    background: var(--bj-surface);
  }

  .bj-rail-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
  }

  .bj-rail-head h3 {
    margin: 0;
    font-size: 0.9rem;
    font-weight: 600;
    color: var(--bj-text);
  }

  .bj-rail-head p {
    margin: 3px 0 0;
    font-size: 0.76rem;
    color: var(--bj-muted);
    line-height: 1.4;
  }

  .bj-party-quick {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .bj-roster-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .bj-roster-row {
    display: grid;
    grid-template-columns: 28px minmax(0, 1fr) auto;
    align-items: center;
    gap: 10px;
    padding: 8px 10px;
    border: 1px solid var(--bj-hairline);
    border-radius: 9px;
    background: var(--bj-control-bg);
  }

  .bj-roster-row img {
    width: 28px;
    height: 28px;
    border-radius: 50%;
    object-fit: cover;
    border: 1px solid var(--bj-hairline-strong);
  }

  .bj-roster-copy {
    display: grid;
    min-width: 0;
    gap: 2px;
  }

  .bj-roster-copy strong {
    font-size: 0.82rem;
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .bj-roster-copy small {
    font-size: 0.72rem;
    color: var(--bj-muted);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .bj-research-box {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .bj-research-target {
    margin: 0;
    font-size: 0.8rem;
    color: var(--bj-muted);
  }

  .bj-research-target strong {
    color: var(--bj-text);
  }

  .bj-rail-field {
    display: flex;
    flex-direction: column;
    gap: 5px;
  }

  .bj-rail-field > span {
    font-family: var(--suite-font-mono, "Bestiary JetBrains Mono", monospace);
    font-size: 0.65rem;
    font-weight: 600;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--bj-muted);
  }

  .bj-primary-btn,
  .bj-pill-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
    height: 32px;
    margin: 0;
    padding: 0 12px;
    border-radius: 8px;
    font-family: inherit;
    font-size: 0.78rem;
    font-weight: 500;
    line-height: 1;
    cursor: pointer;
    transition:
      background-color 120ms ease,
      border-color 120ms ease,
      transform 80ms ease;
  }

  .bj-primary-btn {
    border: 0;
    background: var(--bj-primary-bg);
    color: var(--bj-primary-text);
    font-weight: 600;
  }

  .bj-primary-btn:hover:not(:disabled) {
    opacity: 0.92;
  }

  .bj-pill-btn {
    border: 1px solid var(--bj-hairline-strong);
    background: var(--bj-control-bg);
    color: var(--bj-text);
  }

  .bj-pill-btn:hover:not(:disabled) {
    background: var(--bj-control-hover);
  }

  .bj-pill-btn > i {
    color: var(--bj-muted);
    font-size: 0.74rem;
  }

  .bj-wide-btn {
    width: 100%;
  }

  .bj-ghost-danger-btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 28px;
    margin: 0;
    padding: 0 9px;
    border: 1px solid transparent;
    border-radius: 7px;
    background: transparent;
    color: var(--suite-danger, #ea7670);
    font-family: inherit;
    font-size: 0.74rem;
    font-weight: 500;
    cursor: pointer;
  }

  .bj-ghost-danger-btn:hover:not(:disabled) {
    background: rgb(234 118 112 / 12%);
  }

  .bj-rail-note,
  .bj-rail-empty {
    display: flex;
    align-items: center;
    gap: 7px;
    margin: 0;
    font-size: 0.76rem;
    color: var(--bj-muted);
    line-height: 1.45;
  }

  .bj-rail-note.is-positive {
    color: var(--bj-bar-complete);
  }

  .bj-rail-note.is-danger {
    color: var(--suite-danger, #ea7670);
  }

  .bj-channel-tabs {
    display: inline-flex;
    flex-wrap: wrap;
    gap: 4px;
    padding: 3px;
    border: 1px solid var(--bj-hairline);
    border-radius: 9px;
    background: var(--bj-sunken);
  }

  .bj-channel-btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 28px;
    margin: 0;
    padding: 0 10px;
    border: 0;
    border-radius: 7px;
    background: transparent;
    color: var(--bj-muted);
    font-family: inherit;
    font-size: 0.76rem;
    font-weight: 500;
    cursor: pointer;
  }

  .bj-channel-btn:hover {
    color: var(--bj-text);
  }

  .bj-channel-btn.is-active {
    background: var(--bj-elevated);
    color: var(--bj-text);
  }

  .bj-channel-btn em {
    font-style: normal;
    font-family: var(--suite-font-mono, "Bestiary JetBrains Mono", monospace);
    font-size: 0.68rem;
    opacity: 0.75;
  }

  .bj-channel-hint {
    margin: 0;
    font-size: 0.74rem;
    color: var(--bj-muted);
  }

  .bj-comment-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .bj-comment-item {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 10px 12px;
    border: 1px solid var(--bj-hairline);
    border-radius: 9px;
    background: var(--bj-control-bg);
  }

  .bj-comment-item.is-editing {
    border-color: var(--bj-focus-border);
  }

  .bj-comment-header {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .bj-comment-header img {
    width: 20px;
    height: 20px;
    border-radius: 50%;
    object-fit: cover;
  }

  .bj-comment-header strong {
    font-size: 0.78rem;
    font-weight: 600;
  }

  .bj-comment-header time {
    font-size: 0.7rem;
    color: var(--bj-muted);
  }

  .bj-pin-flag {
    margin-left: auto;
    font-size: 0.68rem;
    color: var(--bj-muted);
  }

  .bj-comment-text {
    font-size: 0.8rem;
    line-height: 1.48;
    color: var(--bj-text);
    overflow-wrap: anywhere;
  }

  .bj-comment-text :global(p) {
    margin: 0 0 6px;
  }

  .bj-comment-text :global(p:last-child) {
    margin-bottom: 0;
  }

  .bj-comment-actions {
    display: flex;
    align-items: center;
    gap: 4px;
  }

  .bj-tiny-btn,
  .bj-tiny-icon-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    height: 24px;
    margin: 0;
    padding: 0 7px;
    border: 1px solid var(--bj-hairline);
    border-radius: 6px;
    background: transparent;
    color: var(--bj-muted);
    font-family: inherit;
    font-size: 0.7rem;
    cursor: pointer;
  }

  .bj-tiny-icon-btn {
    width: 24px;
    padding: 0;
  }

  .bj-tiny-btn:hover,
  .bj-tiny-icon-btn:hover {
    color: var(--bj-text);
    background: var(--bj-control-hover);
  }

  .bj-tiny-btn.is-active {
    color: var(--bj-text);
    border-color: var(--bj-focus-border);
  }

  .bj-tiny-icon-btn.is-danger:hover {
    color: var(--suite-danger, #ea7670);
  }

  .bj-comment-composer {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding-top: 4px;
  }

  .bj-editing-note {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 0;
    font-size: 0.74rem;
    color: var(--bj-muted);
  }

  .bj-comment-composer textarea {
    width: 100%;
    min-height: 74px;
    padding: 9px 11px;
    border: 1px solid var(--bj-hairline-strong);
    border-radius: 9px;
    background: var(--bj-sunken);
    color: var(--bj-text);
    font-family: inherit;
    font-size: 0.82rem;
    line-height: 1.45;
    resize: vertical;
    outline: none;
  }

  .bj-comment-composer textarea:focus {
    border-color: var(--bj-focus-border);
  }

  .bj-composer-actions {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .bj-share-check {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    font-size: 0.76rem;
    color: var(--bj-muted);
    cursor: pointer;
  }

  .bj-tier-groups {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .bj-tier-group h4 {
    display: flex;
    align-items: center;
    gap: 7px;
    margin: 0 0 8px;
    font-family: var(--suite-font-mono, "Bestiary JetBrains Mono", monospace);
    font-size: 0.68rem;
    font-weight: 600;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--bj-muted);
  }

  .bj-tier-group h4 em {
    font-style: normal;
    opacity: 0.75;
  }

  .bj-tier-rows {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .bj-tier-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 7px 10px;
    border: 1px solid var(--bj-hairline);
    border-radius: 8px;
    background: var(--bj-control-bg);
  }

  .bj-tier-row.is-child {
    margin-left: 16px;
  }

  .bj-tier-row.is-overridden {
    border-color: var(--bj-focus-border);
  }

  .bj-tier-row-label {
    display: grid;
    min-width: 0;
    gap: 2px;
  }

  .bj-tier-row-label span {
    font-size: 0.78rem;
    color: var(--bj-text);
  }

  .bj-tier-row-label small {
    font-size: 0.7rem;
    color: var(--bj-muted);
  }
</style>
