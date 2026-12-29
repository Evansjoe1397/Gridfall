import type { PlayerId } from '../../shared/game.ts';
import type { ServerMessages } from '../../shared/protocol.ts';

// The server sends metadata, optional private-combat status, then state. A later
// choice can change the locks without producing a new game revision.
export class OnlineSnapshots {
  private received = -1;
  private displayed = -1;
  private status = { revision: -1, submittedPlayerIds: [] as PlayerId[] };
  revision = 0;

  acceptState() {
    if (this.revision <= this.received) return false;
    this.received = this.revision;
    return true;
  }

  display(revision: number) {
    this.displayed = revision;
  }

  update(status: ServerMessages['combat-stack-status']) {
    if (status.revision < this.revision || status.revision < this.status.revision) return false;
    if (this.status.revision === status.revision
      && this.status.submittedPlayerIds.join() === status.submittedPlayerIds.join()) return false;
    this.status = status;
    return this.displayed === status.revision;
  }

  get submitted(): readonly PlayerId[] {
    return this.status.revision === this.displayed ? this.status.submittedPlayerIds : [];
  }
}
