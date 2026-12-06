# Flappy Chase — Remix 02 verification

This file documents the five repeatable gameplay checks used to verify the current Remix 03 game against the Remix 02 requirements.

## Run the tests

Install Node.js 20 or newer, open a terminal in the repository root, and run:

```bash
node --test tests/game.test.js
```

The tests use Node's built-in test runner and a small simulated browser environment. No extra packages are required. A GitHub Actions workflow also runs the same command on pushes to `main` and pull requests targeting `main`.

## Five checks and expected results

| Check | Action | Expected result |
|---|---|---|
| 1. Start | Click **Start flying** | Start overlay hides, the score displays `0 / 30`, and the boost is ready |
| 2. Controls | Press **Space** and click **FLAP** | The player bird moves upward |
| 3. New rule | Press **W**, then try W again before recharge | The rival moves backward; boost shows **BOOSTING!**, then cooldown; W cannot bypass cooldown and becomes available again |
| 4. Ending | Complete a round, then test chase and obstacle losses | 30 pipes shows **Flight complete!**; chase loss shows **Too close!**; obstacle/ground loss shows **Nice try!** |
| 5. Restart | Restart from an ending with the button or **Enter** | The overlay hides, score resets to `0 / 30`, boost returns to **READY**, and the victory styling is cleared |

## What the special rule changes

The W key is more than a visual effect. It immediately reduces the rival's chase meter, moves the rival backward, increases scrolling speed for the boost, and then enters a cooldown. The player must decide when to spend that escape window.

## Classmate playtest feedback and improvement

A classmate tried the Remix 02 version and reported one visual nitpick:

- **What the classmate noticed:** The speed streaks looked like odd, detached lines behind the player's bird.
- **Why it was confusing:** The lines appeared too far away from the bird, so they did not clearly communicate that the player was boosting.
- **Fix made:** The speed streak positions now follow the player's vertical position, stay close behind the bird's fixed horizontal position, and are drawn before the rival and player birds. This makes them read as motion streaks rather than unrelated lines.
- **Code location:** `drawSpeedLines()` in `game.js`, called from `draw()` before `drawRival()` and `drawBird()`.
- **Retest evidence:** The updated game was subsequently opened by the user and its round/victory screen was confirmed to work. A separate second play by the classmate specifically checking the revised speed streaks was not recorded.

This documents the classmate's actual reported feedback and the improvement made. The automated five-check suite verifies the game flow and boost mechanic; visual placement of the streaks should also be checked in the browser.


## Latest automated run

<details>
<summary>GitHub Actions result</summary>

- Workflow: **Flappy Chase gameplay checks**
- Result: **Passed**
- Tests: **5**
- Passed: **5**
- Failed: **0**
- Run: https://github.com/lithium-battery-03/game-dev-repository/actions/runs/47591813074
- Tested commit: `6b750756160b5c058db55566d6f638e6a8c95ebf`

</details>

## One bug fix explained

A previous victory-screen check showed the boost HUD still displaying **BOOSTING!** after the round had ended. The `finish(reason)` function in `game.js` now clears the active boost and cooldown values, refreshes the meters, and then displays **ESCAPED** for a win or **ROUND OVER** for a loss. The ending test checks those labels for the win, chase-loss, and obstacle-loss states.
