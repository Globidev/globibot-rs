//! The drawings of members in the Museum of Lore: the same ones as the movienight plugin sends

use std::{path::Path, sync::Arc};

use axum::{
    Json,
    extract::{Query, State},
    http::{StatusCode, header},
    response::{IntoResponse, Response},
};
use globibot_core::serenity::all::UserId;
use itertools::Itertools;

use crate::LlmPlugin;

#[derive(Debug, serde::Serialize)]
pub struct Art {
    /// Who is on it
    user_id: UserId,
    width: u32,
    height: u32,
    #[serde(skip)]
    png: axum::body::Bytes,
}

/// Leaves out the ones it can't read: they're only decoration
pub fn load(directory: &Path) -> Vec<Art> {
    common::art::ARTS
        .iter()
        .filter_map(|&(user_id, file_name)| {
            let art = std::fs::read(directory.join(file_name))
                .map_err(|err| err.to_string())
                .and_then(|png| {
                    let (width, height) = png_size(&png).ok_or("not a PNG")?;
                    Ok(Art {
                        user_id: UserId::new(user_id),
                        width,
                        height,
                        png: png.into(),
                    })
                });
            art.inspect_err(|err| tracing::warn!("Failed to load the art {file_name}: {err}"))
                .ok()
        })
        .collect_vec()
}

/// Always at the same place, right at the start
fn png_size(png: &[u8]) -> Option<(u32, u32)> {
    let header = png.strip_prefix(b"\x89PNG\r\n\x1a\n")?.get(4..)?;
    let size = header.strip_prefix(b"IHDR")?;
    let read = |at: usize| Some(u32::from_be_bytes(size.get(at..at + 4)?.try_into().ok()?));
    Some((read(0)?, read(4)?))
}

pub async fn web_list(State(plugin): State<Arc<LlmPlugin>>) -> Response {
    Json(&plugin.arts).into_response()
}

#[derive(Debug, serde::Deserialize)]
pub struct WebImageQuery {
    user_id: UserId,
}

pub async fn web_image(
    State(plugin): State<Arc<LlmPlugin>>,
    Query(WebImageQuery { user_id }): Query<WebImageQuery>,
) -> Response {
    let Some(art) = plugin.arts.iter().find(|art| art.user_id == user_id) else {
        return (StatusCode::NOT_FOUND, "No art of them yet").into_response();
    };
    (
        [
            (header::CONTENT_TYPE, "image/png"),
            (header::CACHE_CONTROL, "private, max-age=86400"),
            (header::X_CONTENT_TYPE_OPTIONS, "nosniff"),
        ],
        art.png.clone(),
    )
        .into_response()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_the_size_of_a_png() {
        let mut png = b"\x89PNG\r\n\x1a\n\0\0\0\rIHDR".to_vec();
        png.extend([0, 0, 7, 128, 0, 0, 4, 56, 8, 2]);
        assert_eq!(png_size(&png), Some((1920, 1080)));
        assert_eq!(png_size(&png[..20]), None);
        assert_eq!(png_size(b"GIF89a"), None);
        assert!(load(Path::new("/nowhere")).is_empty());
    }
}
