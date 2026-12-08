const DEFAULT_CONNECTION_WAIT_MS = 120000;

let connectionState = "disconnected";
let connectionError = new Error("[WHATSAPP] Conexão indisponível.");
let connectionWaiters = new Set();

function setConnectionState(state, errorMessage) {
  connectionState = state;
  connectionError = state === "disconnected"
    ? new Error(errorMessage || "[WHATSAPP] Conexão indisponível.")
    : null;

  if (state === "open") {
    for (const waiter of connectionWaiters) {
      clearTimeout(waiter.timer);
      connectionWaiters.delete(waiter);
      waiter.resolve(waiter.getSocket());
    }
    return;
  }

  if (state === "disconnected") {
    for (const waiter of connectionWaiters) {
      clearTimeout(waiter.timer);
      connectionWaiters.delete(waiter);
      waiter.reject(connectionError);
    }
  }
}

function isOpen() {
  return connectionState === "open";
}

function isConnected(socket) {
  return isOpen() && Boolean(socket?.user);
}

function waitForConnection(getSocket, timeoutMs = DEFAULT_CONNECTION_WAIT_MS) {
  if (isOpen()) {
    const socket = getSocket();
    if (socket) return Promise.resolve(socket);
  }

  if (connectionState === "disconnected") {
    return Promise.reject(connectionError);
  }

  return new Promise((resolve, reject) => {
    const waiter = { getSocket, resolve, reject, timer: null };
    waiter.timer = setTimeout(() => {
      connectionWaiters.delete(waiter);
      reject(new Error(
        `[WHATSAPP] A conexão não foi restabelecida em ${Math.round(timeoutMs / 1000)} segundos; envio cancelado.`
      ));
    }, timeoutMs);
    connectionWaiters.add(waiter);
  });
}

async function sendWhenConnected(send, getSocket, timeoutMs) {
  let socket = await waitForConnection(getSocket, timeoutMs);

  try {
    return await send(socket);
  } catch (error) {
    if (isOpen() && getSocket() === socket) {
      throw error;
    }

    socket = await waitForConnection(getSocket, timeoutMs);
    return send(socket);
  }
}

module.exports = {
  DEFAULT_CONNECTION_WAIT_MS,
  setConnectionState,
  isConnected,
  waitForConnection,
  sendWhenConnected
};
