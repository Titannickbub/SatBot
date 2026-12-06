const assert = require("node:assert/strict");
const test = require("node:test");
const bronxys = require("../functions/bronxys");
const playCommand = require("../commands/downloads/play");
const videoCommand = require("../commands/downloads/video");
const autoDownloadMiddleware = require("../middlewares/autodownload");

const youtubeLinks = [
    "https://www.youtube.com/watch?v=abc123",
    "https://youtu.be/abc123",
    "https://m.youtube.com/shorts/abc123",
    "https://music.youtube.com/watch?v=abc123",
    "https://youtube.com/live/abc123",
    "https://www.youtube-nocookie.com/embed/abc123"
];

test("all YouTube link forms use the same media detector", () => {
    for (const url of youtubeLinks) {
        assert.deepEqual(bronxys.detectMediaLinkType(url), {
            platform: "youtube",
            type: "audio"
        }, url);
    }

    assert.equal(bronxys.detectMediaLinkType("https://youtube.com.example.org/watch?v=abc123"), null);
});

test("Auto Download processes the same YouTube link forms", async () => {
    const originalAutodownload = bronxys.autodownloadSupportedLink;
    const downloadedUrls = [];
    bronxys.autodownloadSupportedLink = async url => {
        downloadedUrls.push(url);
        return {
            type: "audio",
            buffer: Buffer.from("audio"),
            filename: "audio.mp3",
            title: "Test audio"
        };
    };

    try {
        for (const url of youtubeLinks) {
            const message = {
                text: url,
                prefix: "!",
                platform: "whatsapp",
                chatId: "test-chat",
                userId: "test-user@s.whatsapp.net",
                isPrivate: true,
                react: async () => {},
                replyAudio: async () => {}
            };
            assert.equal(await autoDownloadMiddleware.execute(message), false, url);
        }
    } finally {
        bronxys.autodownloadSupportedLink = originalAutodownload;
    }

    assert.deepEqual(downloadedUrls, youtubeLinks);
});

test("play and video accept the same YouTube link forms", async () => {
    const originals = {
        getYouTubeMetadata: bronxys.getYouTubeMetadata,
        searchYouTube: bronxys.searchYouTube,
        downloadYouTubeAudio: bronxys.downloadYouTubeAudio,
        downloadYouTubeVideo: bronxys.downloadYouTubeVideo,
        checkFileSize: bronxys.checkFileSize
    };
    const audioDownloads = [];
    const videoDownloads = [];
    bronxys.getYouTubeMetadata = async url => ({
        titulo: "Test audio",
        tempo: "1:00",
        autor: "Test channel",
        thumb: null,
        url
    });
    bronxys.searchYouTube = async () => [];
    bronxys.downloadYouTubeAudio = async url => {
        audioDownloads.push(url);
        return Buffer.from("audio");
    };
    bronxys.downloadYouTubeVideo = async url => {
        videoDownloads.push(url);
        return Buffer.from("video");
    };
    bronxys.checkFileSize = () => {};

    try {
        for (const url of youtubeLinks) {
            const replies = [];
            const message = {
                args: [url],
                prefix: "!",
                platform: "discord",
                react: async () => {},
                reply: async payload => replies.push(payload),
                replyImg: async () => {},
                replyAudio: async () => {},
                replyVideo: async () => {}
            };

            await playCommand.execute(message);
            await videoCommand.execute(message);
            assert.deepEqual(replies, [], url);
        }
    } finally {
        Object.assign(bronxys, originals);
    }

    assert.equal(audioDownloads.length, youtubeLinks.length);
    assert.equal(videoDownloads.length, youtubeLinks.length);
    assert.deepEqual(audioDownloads, youtubeLinks);
    assert.deepEqual(videoDownloads, youtubeLinks);
});
