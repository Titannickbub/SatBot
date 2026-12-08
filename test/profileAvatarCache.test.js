const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const profileAvatarCache = require("../functions/profileAvatarCache");

test("profile avatar cache persists images by platform identity without exposing the ID in filenames", async t => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "satbot-profile-avatars-"));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const cache = profileAvatarCache.createProfileAvatarCache({ directory });
  const image = Buffer.from("webp-image");

  await cache.write("whatsapp", "123@s.whatsapp.net", image);

  const cached = await cache.read("whatsapp", "123@s.whatsapp.net");
  assert.deepEqual(cached.buffer, image);
  assert.ok(cached.ageMs >= 0);
  const [fileName] = await fs.readdir(directory);
  assert.match(fileName, /^[a-f0-9]{64}\.webp$/);
  assert.equal(fileName.includes("123"), false);
});
