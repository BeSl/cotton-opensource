use axum::{
    extract::{
        ws::{Message, WebSocket},
        State, WebSocketUpgrade,
    },
    response::Response,
    routing::get,
    Router,
};
use futures::{sink::SinkExt, stream::StreamExt};
use std::sync::Arc;
use tokio::sync::broadcast;

use crate::AppState;

pub fn routes() -> Router<AppState> {
    Router::new().route("/", get(ws_handler))
}

async fn ws_handler(
    ws: WebSocketUpgrade,
    State(state): State<AppState>,
) -> Response {
    ws.on_upgrade(|socket| handle_socket(socket, state))
}

async fn handle_socket(socket: WebSocket, state: AppState) {
    let (mut sender, mut receiver) = socket.split();

    // Simple echo for now - can be extended with room subscriptions
    while let Some(Ok(msg)) = receiver.next().await {
        if let Message::Text(text) = msg {
            tracing::info!("Received: {}", text);
            
            if sender
                .send(Message::Text(format!("Echo: {}", text)))
                .await
                .is_err()
            {
                break;
            }
        }
    }
}
