import { trackedObject } from "@ember/reactive/collections";
import { find, render, rerender, waitUntil } from "@ember/test-helpers";
import { module, test } from "qunit";
import { setupRenderingTest } from "discourse/tests/helpers/component-test";
import DCalendarDateTimeInput from "discourse/ui-kit/d-calendar-date-time-input";

module("Integration | Component | DCalendarDateTimeInput", function (hooks) {
  setupRenderingTest(hooks);

  test("applies the latest date and minimum date when the picker loads", async function (assert) {
    const pickerLoad = Promise.withResolvers();
    class DelayedCalendar extends DCalendarDateTimeInput {
      _loadPicker() {
        return pickerLoad.promise;
      }
    }

    const state = trackedObject({ date: "2026-04-10", minDate: "2026-04-09" });
    const rendering = render(
      <template>
        <DelayedCalendar
          @date={{state.date}}
          @datePickerId="test"
          @minDate={{state.minDate}}
        />
      </template>
    );
    await waitUntil(() => find(".calendar-date-time-input"));
    assert.dom(".pika-table").doesNotExist("the picker has not loaded yet");

    state.date = "2026-04-20";
    state.minDate = "2026-04-18";
    await rerender();

    pickerLoad.resolve(import("pikaday"));
    await rendering;

    assert
      .dom(".pika-table td.is-selected .pika-day")
      .hasText("20", "the updated date is selected");
    assert
      .dom('td.is-disabled .pika-day[data-pika-day="17"]')
      .exists("the day before the updated minimum is disabled");
    assert
      .dom('td:not(.is-disabled) .pika-day[data-pika-day="18"]')
      .exists("the updated minimum date is selectable");
  });
});
