# PRD: Ball Run

Senior game developer · 27 December 2026 · 35-minute build

## Goal

Steer a ball through gaps in falling walls and survive 60 seconds.

## Controls and rules

- **Move:** hold Left/Right, A/D, or either half of the screen.
- **Start/restart:** Space or tap; restart resets everything.
- **Score:** +1 per wall passed.
- **Win/lose:** survive 60 s to win; touch a wall to lose.

## Build (35 min)

One HTML file, canvas 360 × 640 scaled to fit. Walls speed up from 180 to 360 px/s, 220 px apart. Ball: 14 px radius, 300 px/s. Gaps: 110 px wide, shifting at most 120 px.

Plan: movement 12 min, walls and rules 15 min, testing 8 min.

## Out of scope

Server, sign-in, external art, leaderboards, levels, saved scores, sound, power-ups, jumping, 3D, menus.
