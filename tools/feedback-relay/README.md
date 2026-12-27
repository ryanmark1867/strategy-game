# Feedback relay

The game's **Feedback** button sends each player's feedback here, and this relay files it as a GitHub issue. Players need no GitHub account, and nothing about them is sent.

The relay is needed because creating an issue takes a GitHub token. A token in the game's own code would be public, so it lives in this small Google Apps Script web app instead. The service is free and runs under your Google account.

Until the relay is set up, Submit shows a link that opens GitHub's new-issue form with the feedback already filled in. Posting through that link needs a GitHub account.

## Setup (about 10 minutes, once)

1. **Make a token.** On GitHub, open Settings > Developer settings > Fine-grained tokens > Generate new token.
   - Repository access: **Only select repositories**, then pick the game's repository.
   - Permissions: **Issues: Read and write**. Nothing else.
   - Set an expiry date and note it. When the token expires, feedback falls back to the GitHub link until you replace it.
2. **Create the script.** Go to https://script.google.com and choose New project.
   - Name it "Europe Aflame feedback relay".
   - Replace the contents of `Code.gs` with the `Code.gs` file in this folder.
3. **Store the settings.** Open Project Settings (the gear icon) > Script properties and add:
   - `GITHUB_TOKEN`: the token from step 1;
   - `GITHUB_REPO`: `ryanmark1867/strategy-game`;
   - optionally `HOURLY_LIMIT`: the most issues per hour from all players together (default 20).
4. **Test it.** In the editor, choose `testRelay` in the function list and press Run. Allow the permissions it asks for: connecting to an external service, for GitHub. A test issue should appear in the repository; close it.
5. **Deploy.** Choose Deploy > New deployment > type **Web app**.
   - Execute as: **Me**.
   - Who has access: **Anyone**.
   - Copy the web app URL. It ends in `/exec`.
6. **Connect the game.** In `js/feedback.js`, set `ENDPOINT` to that URL, then publish the game as usual: push for the website, and a new release for the Android app.

If you edit `Code.gs` later, choose Deploy > Manage deployments > Edit > Version: New version. The URL stays the same.

## What a feedback issue looks like

- **Title:** the type of feedback and the first line of the details, for example `[Bug] Rail move into Poland fails`.
- **Labels:** `player-feedback` plus `bug`, `enhancement` or `question`.
- **Body:** the categories chosen, the player's details as a quote, and, if the player left the box ticked, a folded table of game details. The table shows game version, platform, screen size, scenario and game date.

Player text can't notify anyone: `@names`, `#numbers` and HTML in it are neutralised.

## Limits and abuse

- A hidden form field catches simple bots. Their submissions are dropped without an error.
- The game allows one submission a minute per player.
- The relay files at most `HOURLY_LIMIT` issues an hour in total. Beyond that, players get the GitHub link instead.
- To stop all feedback at once, delete the token on GitHub or remove `GITHUB_TOKEN` from the script properties.
