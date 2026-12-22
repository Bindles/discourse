/* eslint-disable ember/no-classic-components */
import Component from "@ember/component";
import { action } from "@ember/object";
import { cancel } from "@ember/runloop";
import { tagName } from "@ember-decorators/component";
import { bind } from "discourse/lib/decorators";
import discourseLater from "discourse/lib/later";
import DButton from "discourse/ui-kit/d-button";

@tagName("")
export default class DCopyButton extends Component {
  copyIcon = "copy";
  copyClass = "btn-primary";
  announcement = "";

  #restoreTimer;

  init() {
    super.init(...arguments);

    this.copyTranslatedLabel = this.translatedLabel;
  }

  willDestroy() {
    super.willDestroy(...arguments);
    cancel(this.#restoreTimer);
  }

  @bind
  _restoreButton() {
    if (this.isDestroying || this.isDestroyed) {
      return;
    }

    this.set("copyIcon", "copy");
    this.set("copyClass", "btn-primary");
    this.set("copyTranslatedLabel", this.translatedLabel);
    this.set("announcement", "");
  }

  @action
  copy() {
    const target = document.querySelector(this.selector);
    target.select();
    target.setSelectionRange(0, target.value.length);

    try {
      document.execCommand("copy");

      if (this.copied) {
        this.copied();
      }

      this.set("copyIcon", "check");
      this.set("copyClass", "btn-primary ok");
      this.set("copyTranslatedLabel", this.translatedLabelAfterCopy);
      this.set("announcement", this.translatedLabelAfterCopy);

      cancel(this.#restoreTimer);
      this.#restoreTimer = discourseLater(this._restoreButton, 3000);
    } catch {}
  }

  <template>
    <DButton
      @icon={{this.copyIcon}}
      @action={{this.copy}}
      class="copy-button {{this.copyClass}}"
      @ariaLabel={{this.ariaLabel}}
      @translatedLabel={{this.copyTranslatedLabel}}
    />
    <span class="sr-only" aria-live="polite">{{this.announcement}}</span>
  </template>
}
