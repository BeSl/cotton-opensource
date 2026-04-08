use std::{collections::HashMap, sync::Arc, time::Duration};

use redis::{aio::ConnectionManager, AsyncCommands, Client};
use tokio::sync::{mpsc, RwLock};
use tokio_stream::StreamExt;
use uuid::Uuid;

use crate::{config::Config, models::{PresenceEvent, WsEvent}};

#[derive(Default)]
pub struct SessionRegistry {
    sessions: RwLock<HashMap<Uuid, Vec<mpsc::UnboundedSender<WsEvent>>>>,
}

impl SessionRegistry {
    pub async fn register(&self, user_id: Uuid, sender: mpsc::UnboundedSender<WsEvent>) {
        let mut sessions = self.sessions.write().await;
        sessions.entry(user_id).or_default().push(sender);
    }

    pub async fn broadcast_local(&self, user_ids: &[Uuid], event: &WsEvent) {
        let mut sessions = self.sessions.write().await;
        for user_id in user_ids {
            if let Some(connections) = sessions.get_mut(user_id) {
                connections.retain(|sender| sender.send(event.clone()).is_ok());
            }
        }
    }
}

#[derive(Clone)]
pub struct RealtimeBus {
    client: Client,
    stream_name: String,
    live_channel: String,
    presence_prefix: String,
    presence_ttl_secs: u64,
}

impl RealtimeBus {
    pub fn new(config: &Config) -> anyhow::Result<Self> {
        let client = Client::open(config.redis_url.clone())?;
        Ok(Self {
            client,
            stream_name: config.event_stream_name.clone(),
            live_channel: format!("{}:live", config.event_stream_name),
            presence_prefix: "cotton:presence".to_string(),
            presence_ttl_secs: config.ws_presence_ttl_secs,
        })
    }

    async fn connection(&self) -> anyhow::Result<ConnectionManager> {
        Ok(self.client.get_connection_manager().await?)
    }

    pub async fn ping(&self) -> anyhow::Result<()> {
        let mut connection = self.connection().await?;
        let _: String = redis::cmd("PING").query_async(&mut connection).await?;
        Ok(())
    }

    pub async fn publish_durable(&self, event: &WsEvent) -> anyhow::Result<()> {
        let payload = serde_json::to_string(event)?;
        let mut connection = self.connection().await?;
        let _: String = redis::cmd("XADD")
            .arg(&self.stream_name)
            .arg("*")
            .arg("payload")
            .arg(&payload)
            .query_async(&mut connection)
            .await?;
        let _: i64 = connection.publish(&self.live_channel, payload).await?;
        Ok(())
    }

    pub async fn publish_ephemeral(&self, event: &WsEvent) -> anyhow::Result<()> {
        let payload = serde_json::to_string(event)?;
        let mut connection = self.connection().await?;
        let _: i64 = connection.publish(&self.live_channel, payload).await?;
        Ok(())
    }

    pub async fn set_presence(&self, user_id: Uuid, state: &str) -> anyhow::Result<PresenceEvent> {
        let presence = PresenceEvent {
            user_id,
            state: state.to_string(),
            last_seen_at: chrono::Utc::now(),
        };
        let mut connection = self.connection().await?;
        let key = format!("{}:{}", self.presence_prefix, user_id);
        let payload = serde_json::to_string(&presence)?;
        let _: () = connection
            .set_ex(key, payload, self.presence_ttl_secs)
            .await?;
        Ok(presence)
    }

    pub async fn clear_presence(&self, user_id: Uuid) -> anyhow::Result<PresenceEvent> {
        let presence = PresenceEvent {
            user_id,
            state: "offline".to_string(),
            last_seen_at: chrono::Utc::now(),
        };
        let mut connection = self.connection().await?;
        let key = format!("{}:{}", self.presence_prefix, user_id);
        let _: () = connection.del(key).await?;
        Ok(presence)
    }

    pub async fn subscribe(self: Arc<Self>, registry: Arc<SessionRegistry>) {
        loop {
            if let Err(error) = self.run_subscription(registry.clone()).await {
                tracing::error!(?error, "realtime subscription loop failed");
                tokio::time::sleep(Duration::from_secs(2)).await;
            }
        }
    }

    async fn run_subscription(&self, registry: Arc<SessionRegistry>) -> anyhow::Result<()> {
        let mut pubsub = self.client.get_async_pubsub().await?;
        pubsub.subscribe(&self.live_channel).await?;
        let mut stream = pubsub.on_message();

        while let Some(message) = stream.next().await {
            let payload: String = message.get_payload()?;
            let event: WsEvent = serde_json::from_str(&payload)?;
            registry.broadcast_local(&event.user_ids, &event).await;
        }

        Ok(())
    }
}
