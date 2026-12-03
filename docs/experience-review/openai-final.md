# OpenAI independent final experience review

Reviewer: OpenAI Codex, 2026-12-02. These are subjective expert judgments, not measured user satisfaction or a production certification. This review assessed the revised app independently; it did not change app source.

| Dimension | Initial / 10 | Revised / 10 |
|---|---:|---:|
| UI looks | 7.3 | 8.5 |
| UX / usability | 6.3 | 8.1 |
| User feel | 6.6 | 8.3 |
| User journey | 5.8 | 7.8 |
| Overall experience | 6.5 | 8.1 |

**The revised interface is substantially clearer and more trustworthy. It is not a demonstrated 9.7 product.** The revised scores describe the working screens and flows observed below. A later development-server failure interrupted the final handoff and pricing runtime checks; that interruption must be resolved before declaring this pass verified.

## Direct observations

- **Desktop home:** inspected at 1280 × 800 in light mode. The visible editorial headline explains the value, the warm identity remains consistent, and the composer is clearly the primary action. Rada has an explicit discovery description, Kaanze includes “New chat,” Changa explains contribution, and Mushenee announces “Soon.” Saved sessions are expanded with an empty explanation.
- **Mobile home:** at 390 × 844, main content measured 780px tall with scrollHeight 780px: the complete welcome and three prompt cards fit without scrolling. There was no horizontal overflow. The 70px mobile cards are much less bulky than the original 112px cards.
- **First question:** clicking the first prompt with Kiswahili selected filled a Kiswahili draft and focused the textarea. It did not generate a response until Enter. A local demo response completed and the mobile composer remained visible. This proves the interface lifecycle, not live language or model quality.
- **Fresh chat:** clicking “Start a new chat” after that response cleared the old question, response and draft, returning to the welcome screen.
- **Language picker:** search and selection worked. I found a mobile overflow bug during this review: the original revised popover bottom was 931.59px in an 844px viewport. The parent fixed it while this review was running. After reload, its bottom measured 828.02px, and its footer was fully visible at 783–827px; the inner list scrolled independently.
- **Settings:** inspected at 390px in light mode. Settings has a real heading/main landmark. Usage explicitly says its summary is unavailable; no fabricated “100% left” or reset countdown remains. Incognito is disabled and labeled coming soon. The appearance page has a visible mobile section rail. Theme selection worked, including switching back to dark.
- **Discovery:** the live feed loaded 22 article cards during this inspection. “Ask Samiati” describes the card action. The fixed mobile story modal separated image and title: image bottom about 199px, title top about 250px; the bounded dialog scrolled without overlap or horizontal overflow. Source links and the brief/full-article distinction were present.
- **Pricing source review:** prices are explicitly proposed, features and usage differences are still being defined, checkout is unavailable, and the enquiry mailto carries the selected proposal. This removes the previous misleading purchase promise. I did not send an email. The final pricing runtime revisit was interrupted by the server problem below.

## Remaining findings

1. **Resolve the development-server failure before final verification.** After clicking the discovery reader’s “Explore in your language,” the destination `/dashboard?handoff_id=…` returned raw “Internal Server Error.” Retrying did the same. Plain `/dashboard` and `/pricing` then also returned 500, so this is evidence of a broader environment/runtime failure, not proof of a handoff-specific defect. Reported immediately to the parent. The final successful discovery-to-draft handoff still needs a direct check after recovery.
2. **Production value is unverified.** This run used mock identity and a clearly labeled local answer. Real inference, supported-language quality, authentication, account history, access limits, saved reading lists and multiuser behavior require connected end-to-end validation. UI polish cannot certify them.
3. **Navigation still changes character across sections.** Chat uses the persistent sidebar, discovery an editorial page, and settings a separate account panel/rail. The sections look related but still require users to rediscover how to move between them. A consistent cross-section return/navigation pattern would strengthen the journey.
4. **Language choice is only partially reflected in the experience.** Kiswahili prompt drafts are useful, but the card titles and most interface copy stay English. Other languages receive English prompt drafts with an English notice. This is transparent, but less welcoming than a deliberately localized first-use experience validated by speakers.
5. **Publisher content needs more finishing.** The tested story reader excerpt ended with “The post Braz,” a visibly truncated feed artifact. Some nation.africa images were blocked by the current image CSP and fell back. Avoid arbitrary host widening; ensure reviewed publisher hosts and excerpt cleanup cover the feed actually displayed.
6. **The demo still exposes unavailable account paths.** A saved-session link appears beneath copy that correctly says preview chats are not saved. The recovery is honest, but the information architecture could more clearly separate what visitors can try now from what requires account access.

## Evidence

- Revised desktop home: `C:\Users\pc\.t3\userdata\browser-artifacts\browser-screenshot-localhost-mx6113be-34426583.png`
- Revised mobile home after New chat: `C:\Users\pc\.t3\userdata\browser-artifacts\browser-screenshot-localhost-mx611tqc-109af239.png`
- Completed mobile local chat: `C:\Users\pc\.t3\userdata\browser-artifacts\browser-screenshot-localhost-mx611itv-034df4c4.png`
- Mobile picker after fix: `C:\Users\pc\.t3\userdata\browser-artifacts\browser-screenshot-localhost-mx613qng-10d5e050.png`
- Mobile story reader after layout fix: `C:\Users\pc\.t3\userdata\browser-artifacts\browser-screenshot-localhost-mx615bz9-d6952a7d.png`

The repository’s build and test logs were present, but this reviewer did not run those commands. They do not establish live integration behavior. The honest next threshold is a stable, connected core journey tested with real users and speakers, then a new assessment; the 9.7 target has not been demonstrated.

## Bounded follow-up on the latest changes

A later 390 × 844 recheck could not reach the new discovery-to-draft attachment flow: Discover failed before article cards mounted. The browser reported `Invalid src prop (https://www.kbc.co.ke/wp-content/uploads/2026/11/2307422042-scaled.jpg) on next/image, hostname "www.kbc.co.ke" is not configured under images in your next.config.js`. Reloading reproduced the failure and waiting for an article timed out after 10 seconds. This is a concrete current integration blocker associated with the newly optimized images; it was reported immediately to the parent for correction. The saved conversation language before this check was `en`.

Source inspection confirms the new handoff carries question, document and language separately, and the interface contains the new Story context attachment affordance. Those facts are not a runtime verification that the journey completes. The previous 8.1 experience score is not raised by this blocked follow-up, and the latest state must not be called production-ready until the crash is fixed and the handoff is observed working.
