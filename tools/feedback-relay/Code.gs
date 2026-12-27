// Feedback relay for Europe Aflame: a Google Apps Script web app that turns a player's feedback into a GitHub issue.
// The game posts JSON here; this script holds the GitHub token, so no token is ever in the game's public code.
// Setup steps are in README.md next to this file.
//
// Script properties (Project Settings > Script properties):
//   GITHUB_TOKEN  a fine-grained personal access token limited to the game's repository, with "Issues: Read and write"
//   GITHUB_REPO   owner/name of the repository, e.g. ryanmark1867/strategy-game
//   HOURLY_LIMIT  optional, most issues created per hour from all players together (default 20)

const TYPES = { bug: { title: 'Bug', label: 'bug' }, feature: { title: 'Feature request', label: 'enhancement' }, other: { title: 'Feedback', label: 'question' } };
const CATS = ['Historical accuracy', 'Game play', 'Map', 'Overall user interface', 'LOVE IT!!', 'Other'];
const CONTEXT_KEYS = { version: 'Game version', platform: 'Platform', screen: 'Screen', touch: 'Touch screen', scenario: 'Scenario', gameDate: 'Game date', players: 'Players' };
const MAX_TEXT = 4000;

function doPost(e) {
  try {
    const p = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (p.website) return reply({ ok: true });            // honeypot field filled in: a bot, drop it quietly
    const type = TYPES[p.type];
    if (!type) return reply({ ok: false, error: 'bad type' });
    const cats = (Array.isArray(p.categories) ? p.categories : []).filter(c => CATS.indexOf(c) >= 0);
    const text = String(p.text || '').slice(0, MAX_TEXT).trim();

    const props = PropertiesService.getScriptProperties();
    const token = props.getProperty('GITHUB_TOKEN'), repo = props.getProperty('GITHUB_REPO');
    if (!token || !repo) return reply({ ok: false, error: 'relay not configured' });

    // A shared hourly cap, so a flood of submissions can't fill the repository with issues.
    const limit = Number(props.getProperty('HOURLY_LIMIT')) || 20;
    const cache = CacheService.getScriptCache(), key = 'n' + Math.floor(Date.now() / 3600000);
    const lock = LockService.getScriptLock(); lock.waitLock(5000);
    const n = Number(cache.get(key) || 0);
    if (n >= limit) { lock.releaseLock(); return reply({ ok: false, error: 'busy' }); }
    cache.put(key, String(n + 1), 3700); lock.releaseLock();

    const firstLine = text.split('\n')[0].replace(/\s+/g, ' ').slice(0, 70);
    const title = `[${type.title}] ${firstLine ? neutralise(firstLine) : 'Player feedback'}`;
    const lines = [
      `**Type:** ${type.title}`,
      `**Categories:** ${cats.length ? cats.join(', ') : 'none chosen'}`,
      '',
      '**Details:**',
      '',
      text ? neutralise(text).split('\n').map(l => '> ' + l).join('\n') : '_No details given._',
    ];
    if (p.context && typeof p.context === 'object') {
      const rows = Object.keys(CONTEXT_KEYS).filter(k => p.context[k] !== undefined && p.context[k] !== '')
        .map(k => `| ${CONTEXT_KEYS[k]} | ${neutralise(String(p.context[k])).replace(/\|/g, '/').slice(0, 80)} |`);
      if (rows.length) lines.push('', '<details><summary>Game details</summary>', '', '| | |', '|---|---|', ...rows, '', '</details>');
    }
    lines.push('', '---', '_Sent anonymously from the in-game Feedback button._');

    const issue = { title, body: lines.join('\n'), labels: ['player-feedback', type.label] };
    let r = createIssue(repo, token, issue);
    if (r.getResponseCode() === 422 || r.getResponseCode() === 403) { delete issue.labels; r = createIssue(repo, token, issue); }  // labels not allowed: try without
    if (r.getResponseCode() !== 201) return reply({ ok: false, error: 'github ' + r.getResponseCode() });
    return reply({ ok: true, url: JSON.parse(r.getContentText()).html_url });
  } catch (err) {
    return reply({ ok: false, error: 'server error' });
  }
}

function createIssue(repo, token, issue) {
  return UrlFetchApp.fetch(`https://api.github.com/repos/${repo}/issues`, {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true, payload: JSON.stringify(issue),
    headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
  });
}

// Stop player text from notifying GitHub users (@name), linking issues (#12) or adding HTML.
function neutralise(s) {
  return s.replace(/@/g, '@\u200b').replace(/#(\d)/g, '#\u200b$1').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function reply(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// Run this once from the editor (select testRelay, press Run) to check the token and repository: it files a test issue.
function testRelay() {
  const out = doPost({ postData: { contents: JSON.stringify({ type: 'other', categories: ['Other'], text: 'Test issue from the feedback relay setup. Safe to close.' }) } });
  Logger.log(out.getContent());
}
