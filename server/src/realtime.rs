use std::{collections::HashMap, sync::Arc, time::Duration};

use redis::{aio::ConnectionManager, AsyncCommands, Client};
use tokio::sync::{mpsc, Mutex, RwLock};
use tokio_stream::StreamExt;
use uuid::Uuid;

use crate::{
    config::Config,
    models::{PresenceEvent, VoiceEvent, WsEvent},
};

#[derive(Default)]
pub struct SessionRegistry {
    sessions: RwLock<HashMap<Uuid, Vec<mpsc::UnboundedSender<Arc<WsEvent>>>>>,
}

impl SessionRegistry {
    pub async fn register(&self, user_id: Uuid, sender: mpsc::UnboundedSender<Arc<WsEvent>>) {
        let mut sessions = self.sessions.write().await;
        sessions.entry(user_id).or_default().push(sender);
    }

    pub async fn broadcast_local(&self, user_ids: &[Uuid], event: &WsEvent) {
        let event = Arc::new(event.clone());
        let mut sessions = self.sessions.write().await;
        for user_id in user_ids {
            if let Some(connections) = sessions.get_mut(user_id) {
                connections.retain(|sender| sender.send(Arc::clone(&event)).is_ok());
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
    voice_prefix: String,
    presence_ttl_secs: u64,
    conn: Arc<Mutex<Option<ConnectionManager>>>,
}

impl RealtimeBus {
    pub fn new(config: &Config) -> anyhow::Result<Self> {
        let client = Client::open(config.redis_url.clone())?;
        Ok(Self {
            client,
            stream_name: config.event_stream_name.clone(),
            live_channel: format!("{}:live", config.event_stream_name),
            presence_prefix: "cotton:presence".to_string(),
            voice_prefix: "cotton:voice".to_string(),
            presence_ttl_secs: config.ws_presence_ttl_secs,
            conn: Arc::new(Mutex::new(None)),
        })
    }

    async fn connection(&self) -> anyhow::Result<ConnectionManager> {
        let mut guard = self.conn.lock().await;
        if guard.is_none() {
            let conn = self.client.get_connection_manager().await?;
            *guard = Some(conn);
        }
        Ok(guard.as_ref().unwrap().clone())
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

    pub async fn get_presence(&self, user_id: Uuid) -> anyhow::Result<Option<PresenceEvent>> {
        let mut connection = self.connection().await?;
        let key = format!("{}:{}", self.presence_prefix, user_id);
        let payload: Option<String> = connection.get(key).await?;
        match payload {
            Some(payload) => Ok(Some(serde_json::from_str(&payload)?)),
            None => Ok(None),
        }
    }

    fn voice_members_key(&self, room_id: Uuid) -> String {
        format!("{}:room:{}:members", self.voice_prefix, room_id)
    }

    fn voice_state_key(&self, room_id: Uuid, user_id: Uuid) -> String {
        format!("{}:room:{}:user:{}", self.voice_prefix, room_id, user_id)
    }

    pub async fn set_voice_state(
        &self,
        room_id: Uuid,
        user_id: Uuid,
        muted: bool,
        preferred_input_id: Option<String>,
        video_enabled: bool,
        screen_share_enabled: bool,
        source: Option<&str>,
    ) -> anyhow::Result<VoiceEvent> {
        let mut connection = self.connection().await?;
        let members_key = self.voice_members_key(room_id);
        let state_key = self.voice_state_key(room_id, user_id);
        let _: usize = connection.sadd(&members_key, user_id.to_string()).await?;
        let payload = serde_json::to_string(&serde_json::json!({
            "muted": muted,
            "preferred_input_id": preferred_input_id,
            "video_enabled": video_enabled,
            "screen_share_enabled": screen_share_enabled,
        }))?;
        let _: () = connection.set_ex(&state_key, payload, 60).await?;
        self.voice_snapshot(
            room_id,
            user_id,
            true,
            muted,
            preferred_input_id,
            video_enabled,
            screen_share_enabled,
            source,
        )
            .await
    }

    pub async fn clear_voice_state(
        &self,
        room_id: Uuid,
        user_id: Uuid,
        source: Option<&str>,
    ) -> anyhow::Result<VoiceEvent> {
        let mut connection = self.connection().await?;
        let members_key = self.voice_members_key(room_id);
        let state_key = self.voice_state_key(room_id, user_id);
        let _: usize = connection.srem(&members_key, user_id.to_string()).await?;
        let _: usize = connection.del(&state_key).await?;
        self.voice_snapshot(room_id, user_id, false, false, None, false, false, source)
            .await
    }

    pub async fn voice_snapshot(
        &self,
        room_id: Uuid,
        user_id: Uuid,
        joined: bool,
        muted: bool,
        preferred_input_id: Option<String>,
        video_enabled: bool,
        screen_share_enabled: bool,
        source: Option<&str>,
    ) -> anyhow::Result<VoiceEvent> {
        let mut connection = self.connection().await?;
        let members_key = self.voice_members_key(room_id);
        let participant_ids: Vec<String> =
            connection.smembers(&members_key).await.unwrap_or_else(|e| {
                tracing::warn!(?e, "voice_snapshot: failed to get members from Redis");
                Vec::new()
            });
        let participant_user_ids = participant_ids
            .into_iter()
            .filter_map(|value| Uuid::parse_str(&value).ok())
            .collect::<Vec<_>>();

        Ok(VoiceEvent {
            room_id,
            user_id,
            joined,
            muted,
            preferred_input_id,
            video_enabled,
            screen_share_enabled,
            participant_count: participant_user_ids.len() as i64,
            participant_user_ids,
            source: source.map(str::to_string),
        })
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
