const test = require("node:test");
const assert = require("node:assert/strict");
const whatsappConnection = require("../functions/whatsappConnection");

test("connection status is online only while the WhatsApp socket is open", () => {
  const loggedInSocket = { user: { id: "123@s.whatsapp.net" } };
  const unauthenticatedSocket = {};

  whatsappConnection.setConnectionState("disconnected");
  assert.equal(whatsappConnection.isConnected(loggedInSocket), false);

  whatsappConnection.setConnectionState("reconnecting");
  assert.equal(whatsappConnection.isConnected(loggedInSocket), false);

  whatsappConnection.setConnectionState("open");
  assert.equal(whatsappConnection.isConnected(loggedInSocket), true);
  assert.equal(whatsappConnection.isConnected(unauthenticatedSocket), false);

  whatsappConnection.setConnectionState("disconnected");
});

test("send waits for WhatsApp to reconnect before sending", async () => {
  const socket = { id: "reconnected" };
  let activeSocket = null;
  whatsappConnection.setConnectionState("reconnecting");

  const pendingSend = whatsappConnection.sendWhenConnected(
    (currentSocket) => currentSocket.id,
    () => activeSocket,
    100
  );

  activeSocket = socket;
  whatsappConnection.setConnectionState("open");

  assert.equal(await pendingSend, "reconnected");
});

test("send rejects after the connection is definitively unavailable", async () => {
  whatsappConnection.setConnectionState("reconnecting");
  const pendingSend = whatsappConnection.sendWhenConnected(
    () => assert.fail("Should not send while disconnected"),
    () => null,
    100
  );

  whatsappConnection.setConnectionState("disconnected", "WhatsApp logged out.");

  await assert.rejects(pendingSend, /WhatsApp logged out/);
});

test("send retries on the new socket if the old socket disconnects mid-send", async () => {
  const oldSocket = { id: "old" };
  const newSocket = { id: "new" };
  let activeSocket = oldSocket;
  const sentWith = [];
  whatsappConnection.setConnectionState("open");

  const pendingSend = whatsappConnection.sendWhenConnected((socket) => {
    sentWith.push(socket.id);
    if (socket === oldSocket) {
      activeSocket = newSocket;
      whatsappConnection.setConnectionState("reconnecting");
      throw new Error("Socket closed");
    }
    return socket.id;
  }, () => activeSocket, 100);

  setImmediate(() => whatsappConnection.setConnectionState("open"));

  assert.equal(await pendingSend, "new");
  assert.deepEqual(sentWith, ["old", "new"]);
});
