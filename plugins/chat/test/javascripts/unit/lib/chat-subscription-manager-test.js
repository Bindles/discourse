import { getOwner } from "@ember/owner";
import { settled } from "@ember/test-helpers";
import { setupTest } from "ember-qunit";
import { module, test } from "qunit";
import sinon from "sinon";
import ChatChannelSubscriptionManager from "discourse/plugins/chat/discourse/lib/chat-channel-subscription-manager";
import ChatChannelThreadSubscriptionManager from "discourse/plugins/chat/discourse/lib/chat-channel-thread-subscription-manager";
import ChatFabricators from "discourse/plugins/chat/discourse/lib/fabricators";

module("Unit | Lib | chat subscription managers", function (hooks) {
  setupTest(hooks);

  hooks.beforeEach(function () {
    const owner = getOwner(this);

    this.fabricators = new ChatFabricators(owner);

    const messageBus = owner.lookup("service:message-bus");
    sinon.stub(messageBus, "subscribe");
    sinon.stub(messageBus, "unsubscribe");
  });

  hooks.afterEach(function () {
    sinon.restore();
  });

  test("channel manager syncs uploads when matching staged message is sent", function (assert) {
    const channel = this.fabricators.channel({ id: 11 });
    const manager = new ChatChannelSubscriptionManager(this, channel);
    manager.currentUser = { id: 1 };

    const stagedMessage = this.fabricators.message({
      id: "staged-1",
      channel,
      staged: true,
      processed: false,
      message: "",
      cooked: "",
      user: { id: 1, username: "current_user" },
      uploads: [{ id: 1, url: "/uploads/local.png", width: 16, height: 16 }],
    });
    channel.messagesManager.addMessages([stagedMessage]);

    manager.handleSentMessage({
      type: "sent",
      staged_id: "staged-1",
      chat_message: buildChatMessagePayload({
        id: 99,
        uploads: [
          {
            id: 1,
            url: "/uploads/server.png",
            short_path: "/uploads/short-url/server",
            width: 300,
            height: 200,
          },
        ],
      }),
    });

    assert.strictEqual(channel.messagesManager.messages.length, 1);
    assert.strictEqual(stagedMessage.id, 99);
    assert.false(stagedMessage.staged);
    assert.strictEqual(stagedMessage.uploads[0].url, "/uploads/server.png");
    assert.strictEqual(
      stagedMessage.uploads[0].short_path,
      "/uploads/short-url/server"
    );
  });

  test("thread manager syncs uploads when matching staged message is sent", function (assert) {
    const channel = this.fabricators.channel({ id: 12 });
    const thread = this.fabricators.thread({ id: 222, channel });
    const manager = new ChatChannelThreadSubscriptionManager(this, thread);
    manager.currentUser = { id: 1 };

    const stagedMessage = this.fabricators.message({
      id: "staged-2",
      channel,
      staged: true,
      processed: false,
      message: "",
      cooked: "",
      user: { id: 1, username: "current_user" },
      uploads: [
        { id: 2, url: "/uploads/local-thread.png", width: 20, height: 20 },
      ],
    });
    thread.messagesManager.addMessages([stagedMessage]);

    manager.handleSentMessage({
      type: "sent",
      staged_id: "staged-2",
      chat_message: buildChatMessagePayload({
        id: 109,
        uploads: [
          {
            id: 2,
            url: "/uploads/server-thread.png",
            short_path: "/uploads/short-url/server-thread",
            width: 640,
            height: 480,
          },
        ],
      }),
    });

    assert.strictEqual(thread.messagesManager.messages.length, 1);
    assert.strictEqual(stagedMessage.id, 109);
    assert.false(stagedMessage.staged);
    assert.strictEqual(
      stagedMessage.uploads[0].url,
      "/uploads/server-thread.png"
    );
    assert.strictEqual(
      stagedMessage.uploads[0].short_path,
      "/uploads/short-url/server-thread"
    );
  });

  test("channel manager keeps deleted messages visible for category moderators", function (assert) {
    const channel = this.fabricators.channel({
      id: 13,
      meta: { can_moderate: true },
    });
    const message = this.fabricators.message({
      id: 201,
      channel,
      user: { id: 2, username: "other_user" },
    });
    channel.messagesManager.addMessages([message]);

    const manager = new ChatChannelSubscriptionManager(this, channel);
    manager.currentUser = { id: 1, staff: false };

    manager.handleDeleteMessage({
      deleted_id: message.id,
      deleted_at: "2026-03-11T10:00:00.000Z",
      deleted_by_id: 1,
    });

    assert.strictEqual(channel.messagesManager.messages.length, 1);
    assert.strictEqual(message.deletedById, 1);
    assert.strictEqual(message.deletedAt, "2026-03-11T10:00:00.000Z");
    assert.false(message.expanded);
  });

  test("thread manager keeps deleted messages visible for category moderators", function (assert) {
    const channel = this.fabricators.channel({
      id: 14,
      meta: { can_moderate: true },
    });
    const thread = this.fabricators.thread({ id: 223, channel });
    const message = this.fabricators.message({
      id: 202,
      channel,
      user: { id: 2, username: "other_user" },
    });
    thread.messagesManager.addMessages([message]);

    const manager = new ChatChannelThreadSubscriptionManager(this, thread);
    manager.currentUser = { id: 1, staff: false };

    manager.handleDeleteMessage({
      deleted_id: message.id,
      deleted_at: "2026-03-11T10:00:00.000Z",
      deleted_by_id: 1,
    });

    assert.strictEqual(thread.messagesManager.messages.length, 1);
    assert.strictEqual(message.deletedById, 1);
    assert.strictEqual(message.deletedAt, "2026-03-11T10:00:00.000Z");
    assert.false(message.expanded);
  });

  for (const firstEvent of [
    "thread_created",
    "update_thread_original_message",
  ]) {
    test(`channel manager retains the first reply preview when ${firstEvent} arrives first in a batch`, async function (assert) {
      const channel = this.fabricators.channel();
      const originalMessage = this.fabricators.message({ channel });
      channel.messagesManager.addMessages([originalMessage]);
      const manager = new ChatChannelSubscriptionManager(this, channel);
      const threadId = 224;
      const originalMessagePayload = buildChatMessagePayload({
        id: originalMessage.id,
      });
      const events = {
        thread_created: {
          type: "thread_created",
          thread_id: threadId,
          chat_message: {
            ...originalMessagePayload,
            thread: {
              id: threadId,
              original_message: originalMessagePayload,
              preview: { reply_count: 0 },
            },
          },
        },
        update_thread_original_message: {
          type: "update_thread_original_message",
          thread_id: threadId,
          original_message_id: originalMessage.id,
          preview: {
            reply_count: 1,
            last_reply_excerpt: "First reply",
          },
        },
      };

      const secondEvent = Object.keys(events).find(
        (type) => type !== firstEvent
      );
      manager.onMessage(events[firstEvent], 1, 1);
      manager.onMessage(events[secondEvent], 2, 2);
      await settled();

      assert.strictEqual(
        originalMessage.thread?.id,
        threadId,
        "the original message is associated with the new thread"
      );
      assert.strictEqual(
        originalMessage.thread?.preview.replyCount,
        1,
        "the original message shows the first reply count"
      );
      assert.strictEqual(
        originalMessage.thread?.preview.lastReplyExcerpt,
        "First reply",
        "the preview contains the first reply"
      );
    });
  }
});

function buildChatMessagePayload({ id, uploads }) {
  return {
    id,
    message: "",
    cooked: "",
    excerpt: "",
    created_at: "2024-01-01T00:00:00.000Z",
    user: {
      id: 1,
      username: "current_user",
    },
    uploads,
  };
}
