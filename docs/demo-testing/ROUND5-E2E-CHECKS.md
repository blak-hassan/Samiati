# Round 5 Live Production-Build E2E Browser Checks

Executed against `NEXT_PUBLIC_APP_MODE=demo next start` at `390×844` mobile viewport via headless Edge CDP.

**Summary:** 6 / 6 live interactive checks passed.

| Check | Result | Observed Evidence |
| --- | :---: | --- |
| 1. Onboarding multi-select + Kikuyu end-to-end reply | PASS | `tailored=true, kiPrompts=true, placeholder="Ũrenda kũmenya atĩa?", kiReply=true` |
| 2. Rada renders all 5 category-specific SVGs | PASS | `loaded=/demo/africa.svg, /demo/culture.svg, /demo/stories.svg, /demo/tech.svg, /demo/world.svg` |
| 3. Community thread binding (Kiswahili learners isolated) | PASS | `{"hasHeading":true,"leakedNairobi":false,"hasEmptyPrompt":true}` |
| 4. Settings mobile scroll affordance + Account/Privacy/Data controls | PASS | `scrollBtn=true, accountControls=true, privacyLinks=true, dataToggles=true` |
| 5. Billing 1-click plan switch | PASS | `{"clicked":true,"noticeShown":true}` |
| 6. Account recovery preserves validated redirect_url to sign-in | PASS | `href=/sign-in?redirect_url=%2Fdashboard%2Fsettings%2Ffeedback` |
