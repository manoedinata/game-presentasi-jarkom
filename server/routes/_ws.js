import { onOpen, onMessage, onClose } from '../utils/game.js';

export default defineWebSocketHandler({
  open: onOpen,
  message: (peer, message) => onMessage(peer, message.text()),
  close: onClose,
});
