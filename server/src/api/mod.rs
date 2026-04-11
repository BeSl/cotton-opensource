use axum::Router;

mod auth;
mod livekit;
mod messages;
mod presence;
mod rooms;
mod users;

pub fn routes() -> Router<crate::AppState> {
    Router::new()
        .nest("/auth", auth::routes())
        .nest("/livekit", livekit::routes())
        .nest("/presence", presence::routes())
        .nest("/rooms", rooms::routes())
        .nest("/messages", messages::routes())
        .nest("/users", users::routes())
}
