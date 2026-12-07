#![cfg_attr(windows, feature(abi_vectorcall))]
use ext_php_rs::binary::Binary;
use ext_php_rs::prelude::*;

fn pixels_to_bytes_compat(pixels: Vec<i64>) -> PhpResult<Vec<u8>> {
    pixels
        .into_iter()
        .map(|b| {
            if (0..=255).contains(&b) {
                Ok(b as u8)
            } else {
                Err(PhpException::from_message(format!(
                    "Pixel byte value {} out of range [0, 255]",
                    b
                )))
            }
        })
        .collect()
}

fn extract_palette(
    pixels: &[u8],
    width: u32,
    height: u32,
    color_count: u8,
    quality: u8,
) -> PhpResult<Vec<Vec<u8>>> {
    if color_count == 0 {
        modern_colorthief_core::validate_buffer(pixels, width, height)
            .map_err(|error| PhpException::from_message(error.to_string()))?;
        return Ok(Vec::new());
    }
    modern_colorthief_core_gpu::extract_palette_from_buffer(
        pixels,
        width,
        height,
        color_count,
        quality,
    )
    .map(|colors| colors.into_iter().map(|(r, g, b)| vec![r, g, b]).collect())
    .map_err(|error| PhpException::from_message(error.to_string()))
}

#[php_function]
fn get_palette(
    pixels: Binary<u8>,
    width: u32,
    height: u32,
    color_count: Option<u8>,
    quality: Option<u8>,
) -> PhpResult<Vec<Vec<u8>>> {
    let bytes = Vec::from(pixels);
    extract_palette(
        &bytes,
        width,
        height,
        color_count.unwrap_or(10),
        quality.unwrap_or(10),
    )
}

#[php_function]
fn get_color(
    pixels: Binary<u8>,
    width: u32,
    height: u32,
    quality: Option<u8>,
) -> PhpResult<Vec<u8>> {
    let bytes = Vec::from(pixels);
    let palette = modern_colorthief_core_gpu::extract_palette_from_buffer(
        &bytes,
        width,
        height,
        5,
        quality.unwrap_or(10),
    )
    .map_err(|e| PhpException::from_message(e.to_string()))?;

    palette
        .first()
        .copied()
        .map(|(r, g, b)| vec![r, g, b])
        .ok_or_else(|| PhpException::from_message("No color extracted".into()))
}

#[php_function]
fn get_palette_compat(
    pixels: Vec<i64>,
    width: u32,
    height: u32,
    color_count: Option<u8>,
    quality: Option<u8>,
) -> PhpResult<Vec<Vec<u8>>> {
    let bytes = pixels_to_bytes_compat(pixels)?;
    extract_palette(
        &bytes,
        width,
        height,
        color_count.unwrap_or(10),
        quality.unwrap_or(10),
    )
}

#[php_function]
fn get_color_compat(
    pixels: Vec<i64>,
    width: u32,
    height: u32,
    quality: Option<u8>,
) -> PhpResult<Vec<u8>> {
    let bytes = pixels_to_bytes_compat(pixels)?;
    let palette = modern_colorthief_core_gpu::extract_palette_from_buffer(
        &bytes,
        width,
        height,
        5,
        quality.unwrap_or(10),
    )
    .map_err(|e| PhpException::from_message(e.to_string()))?;

    palette
        .first()
        .copied()
        .map(|(r, g, b)| vec![r, g, b])
        .ok_or_else(|| PhpException::from_message("No color extracted".into()))
}

#[php_module]
fn php_module(module: ModuleBuilder) -> ModuleBuilder {
    module
        .function(wrap_function!(get_palette))
        .function(wrap_function!(get_color))
        .function(wrap_function!(get_palette_compat))
        .function(wrap_function!(get_color_compat))
}
