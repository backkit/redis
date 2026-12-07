const redis = require("redis");

class Redis {

  constructor({config, logger}) {
    this.config = config;
    this.logger = logger;
    this.clients = [];
  }

  /**
   * Create new client
   *
   * @return {Promise}
   */
  async makeClient(selectedDb, connectNow) {
    const i = this.clients.length+1;
    const logger = this.logger;
    const redisconf = this.config.get('redis');
    let params = {};
    if (redisconf.url) {
      params.url = redisconf.url;
    } else {
      params.socket = {
        host: redisconf.host || '127.0.0.1',
        port: redisconf.port || 6379
      };
      if (redisconf.user) params.username = redisconf.user;
      if (redisconf.pass) params.password = redisconf.pass;
      if (redisconf.tls) params.tls = (redisconf.tls === true);
    }
    params.database = selectedDb || 0;
    
    const client = redis.createClient(params);

    client.on("connect", (err) => {
      logger.info(`Redis client #${i} connected !`);
    });
    
    client.on("ready", (err) => {
      logger.info(`Redis client #${i} ready !`);
    });
    
    client.on("end", (err) => {
      logger.info(`Redis client #${i}/${this.clients.length} ended !`);
    });
    
    client.on("reconnecting", (err) => {
      logger.info(`Redis client #${i}/${this.clients.length} reconnecting...`);
    });
    
    client.on("error", (err) => {
      logger.error(`Redis client #${i}/${this.clients.length} error: ${err.message}`);
    });

    this.clients.push(client);
    client.once("end", () => {
      const index = this.clients.indexOf(client);
      if (index >= 0) this.clients.splice(index, 1);
    });

    if (typeof(connectNow) === 'undefined' || connectNow === true) {
      await client.connect();
    }
    return client;
  }

  /**
   * Properly disconnect all clients
   */
  async disposeAllClients() {
    const logger = this.logger;
    const clients = this.clients.splice(0);
    const results = await Promise.allSettled(clients.map(async client => {
      if (client.isOpen) await client.close();
    }));
    const failures = results.filter(result => result.status === "rejected");
    if (failures.length) {
      throw new AggregateError(failures.map(result => result.reason), "Redis shutdown failed");
    }
    logger.info(`Redis disposeAllClients: all ${clients.length} clients closed`);
  }

  /**
   * Shortcut to set store an object at $key 
   */
  async stop() {
    await this.disposeAllClients();
  }

  async setObject(key, val, selectedDb) {
    const data = JSON.stringify(val);
    const client = await this.makeClient(selectedDb);
    try {
      await client.set(key, data);
    } finally {
      if (client.isOpen) await client.close();
    }
  }

  /**
   * Shortcut to read value at $key
   * returns parsed json or null
   */
  async getObject(key, selectedDb) {
    const client = await this.makeClient(selectedDb);
    try {
      const value = await client.get(key);
      return value === null ? null : JSON.parse(value);
    } finally {
      if (client.isOpen) await client.close();
    }
  }

}

module.exports = Redis;