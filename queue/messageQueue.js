class MessageQueue {
  constructor() {
    this.queues = new Map(); // Per-chat queues
    this.processing = new Map(); // Track processing status
    this.messageDelay = 50; // Reduced delay for faster processing (ms)
    this.groupMessageDelay = 100; // Reduced delay for group messages (ms)
    this.maxConcurrent = 10; // Increased for better throughput (was 3)
    this.activeSends = 0;
    // Groups whose sender key is already handed out, and the in-flight keying send per group.
    this.keyed = new Set();
    this.keying = new Map();
    this.batchSize = 5; // Process messages in batches
    this.groupBatchDelay = 200; // Delay between batches for groups

    // Periodic cleanup of empty queue entries to prevent memory leaks
    this.cleanupInterval = setInterval(() => {
      this.cleanupEmptyQueues();
    }, 300000); // Every 5 minutes
  }

  /**
   * Clean up empty queue entries to prevent Map memory growth
   */
  cleanupEmptyQueues() {
    let cleaned = 0;
    for (const [chatId, queue] of this.queues.entries()) {
      if (queue.length === 0) {
        this.queues.delete(chatId);
        cleaned++;
      }
    }
    for (const [chatId, status] of this.processing.entries()) {
      if (!status && !this.queues.has(chatId)) {
        this.processing.delete(chatId);
        cleaned++;
      }
    }
    if (cleaned > 0) {
      console.log(`🧹 MessageQueue cleanup: removed ${cleaned} empty entries`);
    }
  }

  /**
   * Add a message to the queue
   * @param {string} chatId - Chat identifier
   * @param {Function} sendFunction - Async function that sends the message
   * @param {number} priority - Priority (lower = higher priority)
   */
  async enqueue(chatId, sendFunction, priority = 1) {
    if (!this.queues.has(chatId)) {
      this.queues.set(chatId, []);
    }

    const queue = this.queues.get(chatId);
    queue.push({ sendFunction, priority, timestamp: Date.now() });

    // Sort by priority (lower number = higher priority)
    queue.sort((a, b) => a.priority - b.priority);

    // Start processing if not already processing
    if (!this.processing.get(chatId)) {
      this.processQueue(chatId);
    }
  }

  /**
   * Process the queue for a specific chat with batch support
   */
  async processQueue(chatId) {
    if (this.processing.get(chatId)) return;
    this.processing.set(chatId, true);

    const queue = this.queues.get(chatId);
    if (!queue) {
      this.processing.set(chatId, false);
      return;
    }

    const isGroup = chatId.endsWith("@g.us");

    while (queue.length > 0) {
      // Process in batches for better performance
      const batchSize = isGroup ? this.batchSize : 1;
      const batch = [];

      // Collect batch
      for (let i = 0; i < batchSize && queue.length > 0; i++) {
        // Wait if too many concurrent sends
        while (this.activeSends >= this.maxConcurrent) {
          await new Promise((resolve) => setTimeout(resolve, 50));
        }

        const message = queue.shift();
        if (message) {
          batch.push(message);
          this.activeSends++;
        }
      }

      // Fire the batch without awaiting it: a slow send (big media upload) must not block later
      // messages in this chat. Concurrency is still capped by maxConcurrent/activeSends.
      // ponytail: no per-chat ordering guarantee now; add a per-chat chain if order ever matters.
      batch.forEach(async (message) => {
        // The first send to a group hands the sender key to every device (slow in a big group, and parallel
        // first sends each redo it), so later sends in that group wait for it. Other chats never wait.
        // Membership changes call rearm(), so the next send keys the new devices alone first.
        let finishKeying;
        let ok = false;
        if (isGroup && !this.keyed.has(chatId)) {
          const first = this.keying.get(chatId);
          if (first) await first;
          else this.keying.set(chatId, new Promise((resolve) => (finishKeying = resolve)));
        }
        try {
          await message.sendFunction();
          ok = true;
        } catch (err) {
          console.error(`Queue send error for ${chatId}:`, err.message);
        } finally {
          if (finishKeying) {
            if (ok) this.keyed.add(chatId);
            this.keying.delete(chatId);
            finishKeying();
          }
          this.activeSends--;
        }
      });

      // Apply delay between batches
      if (queue.length > 0) {
        const delay = isGroup ? this.groupBatchDelay : this.messageDelay;
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }

    this.processing.set(chatId, false);
  }

  /** Group membership changed: the next send must hand out the sender key again before others run. */
  rearm(chatId) {
    this.keyed.delete(chatId);
  }

  /**
   * Get queue stats
   */
  getStats() {
    const stats = {
      totalQueued: 0,
      queuesByChat: {},
      activeSends: this.activeSends,
    };

    for (const [chatId, queue] of this.queues.entries()) {
      stats.totalQueued += queue.length;
      stats.queuesByChat[chatId] = queue.length;
    }

    return stats;
  }

  /**
   * Clear queue for a specific chat
   */
  clearQueue(chatId) {
    if (this.queues.has(chatId)) {
      this.queues.get(chatId).length = 0;
    }
  }
}

// Singleton instance
const messageQueue = new MessageQueue();

export default messageQueue;
