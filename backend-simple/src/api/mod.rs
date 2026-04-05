use axum::{routing::{get, post}, Router};

mod auth;
mod rooms;
mod messages;
mod users;

pub fn routes() -> Router<crate::AppState> {
    Router::new()
        .nest("/auth", auth::routes())
        .nest("/rooms", rooms::routes())
        .nest("/messages", messages::routes())
        .nest("/users", users::routes())
}
