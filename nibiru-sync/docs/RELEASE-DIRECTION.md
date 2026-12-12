# Nibiru Sync — one interface, three steps

**Descoperă → Connect → Profil** are sections of one app, not competing applications. The original Nibiru layout, carousel, and report remain the visual baseline. The new mark is from [Code's logo commit](https://github.com/raducanuandrei/Militari-HACK/commit/de1b956c439ce97ab7ba8a0744bcc1dd3b456c7a). [Radu's implementation](https://github.com/raducanuandrei/Militari-HACK/tree/24d7af1ef0958dca0c11225faa4a0f4b898db93e/nibiru-connect) is the workflow reference; the standalone source stays unchanged.

## The path to demonstrate

1. **Set up.** The first screen asks who you are (brand, artist, creator). Skip is available. The next step separately asks what kind of partner you want. Name, market, and filters remain visible and editable; changing tabs does not submit a search.
2. **Discover.** A real short list shows at most five partners at a time. Skip only replaces a partner when another eligible verified candidate exists. Another paid search requires a new action. Show the sources and what is not known rather than claiming precise compatibility, price, endorsement, or availability.
3. **Connect.** Prepare an offer and review what the partner receives. The owner sees actual activity, may send a reviewed email through a connected account, and may revise a counteroffer. No demo counteroffer is displayed as real. The recipient can answer at the offer link; Gmail reply reading is not part of this release.

## Images and proof

- The festival image embedded in both original standalones is the same artwork; the new WebP is a lighter presentation of it. Role cards use illustrations, not somebody's face as shorthand.
- A candidate photo or logo must belong to the exact candidate and have a checked source; render initials when that cannot be confirmed. Keep image credits. Never substitute the US artist for MGK666 or prioritize toward a weak candidate merely because a photo exists.
- In the read-only research pilot, no outreach or proposal writes are available. For a live Connect instance, see [Gmail setup](GMAIL.md); it needs a persistent backend with an authenticated owner, Google OAuth, and the duplicate-send ledger.
- Report public catalog, protected live research, and authenticated email separately. A mocked pass or a deployment marked READY is not proof of a real Google Search or sent email.
