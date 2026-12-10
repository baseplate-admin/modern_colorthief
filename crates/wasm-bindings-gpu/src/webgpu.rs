use modern_colorthief_core::{ColorthiefError, Rgb};
use wasm_bindgen::prelude::*;

const SHADER: &str = include_str!("../../core_gpu/src/shader.wgsl");
const HELPER: &str = include_str!(concat!(env!("OUT_DIR"), "/helper.js"));

#[wasm_bindgen(js_namespace = globalThis)]
extern "C" {
    #[wasm_bindgen(catch, js_name = "eval")]
    fn eval_helper(code: &str) -> Result<js_sys::Function, JsValue>;
}

fn js_error(value: JsValue) -> ColorthiefError {
    let message = value
        .dyn_ref::<js_sys::Error>()
        .map(|error| String::from(error.message()))
        .unwrap_or_else(|| format!("{value:?}"));
    ColorthiefError::Backend(message)
}

pub(crate) async fn extract_palette(
    pixels: &[u8],
    width: u32,
    height: u32,
    color_count: u8,
    quality: u8,
) -> Result<Vec<Rgb>, ColorthiefError> {
    if pixels.is_empty() {
        return Err(ColorthiefError::EmptyBuffer);
    }
    if width == 0 || height == 0 {
        return Err(ColorthiefError::Backend(
            "Image dimensions must be positive".into(),
        ));
    }
    let expected_size = (width as usize)
        .checked_mul(height as usize)
        .and_then(|count| count.checked_mul(4))
        .ok_or_else(|| {
            ColorthiefError::Backend("Image dimensions exceed the buffer limit".into())
        })?;
    if pixels.len() < expected_size {
        return Err(ColorthiefError::Backend(format!(
            "Buffer too small: expected {expected_size} bytes for {width}x{height} RGBA image, got {}",
            pixels.len()
        )));
    }

    let navigator = js_sys::Reflect::get(&js_sys::global(), &JsValue::from_str("navigator"))
        .map_err(js_error)?;
    let gpu = js_sys::Reflect::get(&navigator, &JsValue::from_str("gpu")).map_err(js_error)?;
    if gpu.is_undefined() || gpu.is_null() {
        return Err(ColorthiefError::Backend("WebGPU is unavailable".into()));
    }

    let args = js_sys::Array::new();
    args.push(&gpu);
    args.push(&JsValue::from_str(SHADER));
    args.push(&js_sys::Uint8Array::from(pixels).into());
    args.push(&JsValue::from(color_count));
    args.push(&JsValue::from(quality));
    let helper = eval_helper(&format!("({HELPER})")).map_err(js_error)?;
    let promise = helper
        .apply(&JsValue::UNDEFINED, &args)
        .map_err(js_error)?
        .dyn_into::<js_sys::Promise>()
        .map_err(js_error)?;
    let palette = wasm_bindgen_futures::JsFuture::from(promise)
        .await
        .map_err(js_error)?
        .dyn_into::<js_sys::Uint32Array>()
        .map_err(js_error)?;

    Ok(palette
        .to_vec()
        .into_iter()
        .map(|rgb| (rgb as u8, (rgb >> 8) as u8, (rgb >> 16) as u8))
        .collect())
}
