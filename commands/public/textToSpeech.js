import tts from "google-tts-api";

const handler = async (sock, msg, from, args, msgInfoObj) => {
  const { sendMessageWTyping, evv, extendedMessageOriginal } = msgInfoObj;
  let lang = "en";
  let message = "";

  // Check if there's text in args or quoted message
  if (args.length > 0 && args[0] !== "hin") {
    message = evv; // Use the full text after command
  } else if (extendedMessageOriginal?.quotedMessage) {
    message =
      extendedMessageOriginal.quotedMessage.conversation ||
      extendedMessageOriginal.quotedMessage.extendedTextMessage?.text ||
      "";
  } else if (evv) {
    message = evv;
  }

  // Handle Hindi language option
  if (args[0] === "hin") {
    lang = "hi";
    if (evv && evv.includes("hin")) {
      message = evv.split("hin")[1].trim();
    } else {
      // If "hin" is specified but no text follows, check quoted message
      if (extendedMessageOriginal?.quotedMessage) {
        message =
          extendedMessageOriginal.quotedMessage.conversation ||
          extendedMessageOriginal.quotedMessage.extendedTextMessage?.text ||
          "";
      }
    }
  }

  // Validate message
  if (!message || message.trim() === "") {
    return msgInfoObj.fail("No text given.");
  }

  // Check message length
  if (message.length >= 200) {
    return msgInfoObj.fail(`Text is too long (${message.length}/200 characters).`);
  }

  try {
    const url = await tts(message, lang, 0);

    if (!url)
      return msgInfoObj.fail("Couldn't make the audio. Try again.");

    await sendMessageWTyping(
      from,
      {
        audio: { url: url },
        mimetype: "audio/mpeg",
        fileName: "eva.mp3",
      },
      { quoted: msg },
    );
  } catch (error) {
    console.error("TTS Error:", error);
    return msgInfoObj.fail("Couldn't make the audio. Try again.");
  }
};

export default () => ({
  cmd: ["say", "tts"],
  desc: "Turn text into a voice message, in English or Hindi.",
  usage: "say <text> | say hin <hindi text> | Reply to message with say",
  example: "say hello everyone",
  handler,
});
