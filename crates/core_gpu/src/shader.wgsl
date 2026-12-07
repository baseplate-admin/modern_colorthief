struct Params {
    sample_count: u32,
    step: u32,
    bucket_count: u32,
    sort_tiles: u32,
}

struct Bucket {
    start: u32,
    length: u32,
    score: vec2<u32>,
    axis: u32,
    color: u32,
}

const LANES: u32 = 8u;
const COLORS: u32 = 256u;

@group(0) @binding(0) var<storage, read> pixels: array<u32>;
@group(0) @binding(1) var<uniform> params: Params;
// The palette occupies the prefix, followed by samples, sort scratch, and bucket records.
@group(0) @binding(2) var<storage, read_write> workspace: array<u32>;

fn rgb(pixel: u32) -> vec3<u32> {
    return (vec3<u32>(pixel) >> vec3<u32>(0u, 8u, 16u)) & vec3<u32>(255u);
}

fn pack_rgb(color: vec3<u32>) -> u32 {
    return color.r | (color.g << 8u) | (color.b << 16u);
}

fn sample_index(index: u32) -> u32 {
    return params.bucket_count + 1u + index;
}

fn bucket_offset(index: u32) -> u32 {
    return sample_index(2u * params.sample_count) + 6u * index;
}

fn split_offset() -> u32 {
    return bucket_offset(params.bucket_count);
}

fn summary_offset() -> u32 {
    return split_offset() + 3u;
}

fn histogram_offset() -> u32 {
    return summary_offset() + LANES * 8u;
}

fn read_bucket(index: u32) -> Bucket {
    let offset = bucket_offset(index);
    return Bucket(
        workspace[offset],
        workspace[offset + 1u],
        vec2<u32>(workspace[offset + 2u], workspace[offset + 3u]),
        workspace[offset + 4u],
        workspace[offset + 5u],
    );
}

fn write_bucket(index: u32, bucket: Bucket) {
    let offset = bucket_offset(index);
    workspace[offset] = bucket.start;
    workspace[offset + 1u] = bucket.length;
    workspace[offset + 2u] = bucket.score.x;
    workspace[offset + 3u] = bucket.score.y;
    workspace[offset + 4u] = bucket.axis;
    workspace[offset + 5u] = bucket.color;
}

// Return a full-width product as (low word, high word) without shaderInt64.
fn multiply_wide(a: u32, b: u32) -> vec2<u32> {
    let low = (a & 65535u) * (b & 65535u);
    let cross_a = (a & 65535u) * (b >> 16u);
    let cross_b = (a >> 16u) * (b & 65535u);
    let middle = (low >> 16u) + (cross_a & 65535u) + (cross_b & 65535u);
    return vec2<u32>(
        (low & 65535u) | (middle << 16u),
        (a >> 16u) * (b >> 16u) + (cross_a >> 16u) + (cross_b >> 16u) + (middle >> 16u),
    );
}

fn greater(a: vec2<u32>, b: vec2<u32>) -> bool {
    return a.y > b.y || (a.y == b.y && a.x > b.x);
}

fn average(sum: vec2<u32>, length: u32) -> u32 {
    // Find the greatest 8-bit value whose product with length does not exceed the sum.
    var quotient = 0u;
    for (var bit = 128u; bit != 0u; bit >>= 1u) {
        let candidate = quotient | bit;
        if !greater(multiply_wide(length, candidate), sum) {
            quotient = candidate;
        }
    }
    return quotient;
}

fn measure(start: u32, length: u32, index: u32, lane: u32) {
    var low = vec3<u32>(255u);
    var high = vec3<u32>(0u);
    var sum_low = vec3<u32>(0u);
    var sum_high = vec3<u32>(0u);
    for (var i = lane; i < length; i += LANES) {
        let color = rgb(workspace[sample_index(start + i)]);
        low = min(low, color);
        high = max(high, color);
        let previous = sum_low;
        sum_low += color;
        sum_high += select(vec3<u32>(0u), vec3<u32>(1u), sum_low < previous);
    }
    // Store per-lane summaries in the device workspace.
    let offset = summary_offset() + lane * 8u;
    workspace[offset] = pack_rgb(low);
    workspace[offset + 1u] = pack_rgb(high);
    for (var channel = 0u; channel < 3u; channel += 1u) {
        workspace[offset + 2u + channel] = sum_low[channel];
        workspace[offset + 5u + channel] = sum_high[channel];
    }
    storageBarrier();

    if lane == 0u {
        for (var i = 1u; i < LANES; i += 1u) {
            let offset = summary_offset() + i * 8u;
            low = min(low, rgb(workspace[offset]));
            high = max(high, rgb(workspace[offset + 1u]));
            for (var channel = 0u; channel < 3u; channel += 1u) {
                let previous = sum_low[channel];
                sum_low[channel] += workspace[offset + 2u + channel];
                sum_high[channel] += workspace[offset + 5u + channel]
                    + select(0u, 1u, sum_low[channel] < previous);
            }
        }
        let spread = high - low;
        // CPU tie order is red, then green, then blue.
        var axis = 0u;
        if spread.g > spread.r {
            axis = 1u;
        }
        if spread.b > spread[axis] {
            axis = 2u;
        }
        let score = multiply_wide(max(1u, spread.r * spread.g * spread.b), length);
        let red = average(vec2<u32>(sum_low.r, sum_high.r), length);
        let green = average(vec2<u32>(sum_low.g, sum_high.g), length);
        let blue = average(vec2<u32>(sum_low.b, sum_high.b), length);
        write_bucket(index, Bucket(start, length, score, axis, red | (green << 8u) | (blue << 16u)));
    }
    // All lanes must finish reading summaries before the next measurement.
    storageBarrier();
}

@compute @workgroup_size(64)
fn collect_samples(
    @builtin(global_invocation_id) id: vec3<u32>,
    @builtin(num_workgroups) groups: vec3<u32>,
) {
    for (var i = id.x; i < params.sample_count; i += groups.x * 64u) {
        workspace[sample_index(i)] = pixels[i * params.step];
    }
}

@compute @workgroup_size(8)
fn initialize(@builtin(local_invocation_index) lane: u32) {
    measure(0u, params.sample_count, 0u, lane);
    if lane == 0u {
        workspace[0] = 1u;
    }
}

@compute @workgroup_size(1)
fn choose_bucket() {
    let count = workspace[0];
    var index = 0u;
    var score = vec2<u32>(0u);
    for (var i = 0u; i < count; i += 1u) {
        let bucket = read_bucket(i);
        if bucket.length > 1u && greater(bucket.score, score) {
            score = bucket.score;
            index = i;
        }
    }
    let bucket = read_bucket(index);
    let selection = split_offset();
    workspace[selection] = bucket.start;
    workspace[selection + 1u] = bucket.length;
    workspace[selection + 2u] = bucket.axis;
    for (var i = index; i + 1u < count; i += 1u) {
        write_bucket(i, read_bucket(i + 1u));
    }
}

fn tile_bounds(tile_index: u32, length: u32) -> vec2<u32> {
    let tile_size = (length + params.sort_tiles - 1u) / params.sort_tiles;
    let first = tile_index * tile_size;
    return vec2<u32>(first, min(first + tile_size, length));
}

@compute @workgroup_size(1)
fn count_channels(@builtin(workgroup_id) group: vec3<u32>) {
    let selection = split_offset();
    let start = workspace[selection];
    let bounds = tile_bounds(group.x, workspace[selection + 1u]);
    let shift = workspace[selection + 2u] * 8u;
    let bin_base = histogram_offset() + group.x * COLORS;
    for (var key = 0u; key < COLORS; key += 1u) {
        workspace[bin_base + key] = 0u;
    }
    for (var i = bounds.x; i < bounds.y; i += 1u) {
        let key = (workspace[sample_index(start + i)] >> shift) & 255u;
        workspace[bin_base + key] += 1u;
    }
}

@compute @workgroup_size(1)
fn prefix_channels() {
    var offset = 0u;
    // Offsets ordered by channel then by tile preserve equal-channel input order.
    for (var key = 0u; key < COLORS; key += 1u) {
        for (var tile = 0u; tile < params.sort_tiles; tile += 1u) {
            let bin = histogram_offset() + tile * COLORS + key;
            let count = workspace[bin];
            workspace[bin] = offset;
            offset += count;
        }
    }
}

@compute @workgroup_size(1)
fn scatter_pixels(@builtin(workgroup_id) group: vec3<u32>) {
    let selection = split_offset();
    let start = workspace[selection];
    let bounds = tile_bounds(group.x, workspace[selection + 1u]);
    let shift = workspace[selection + 2u] * 8u;
    let bin_base = histogram_offset() + group.x * COLORS;
    for (var i = bounds.x; i < bounds.y; i += 1u) {
        let pixel = workspace[sample_index(start + i)];
        let key = (pixel >> shift) & 255u;
        let bin = bin_base + key;
        workspace[sample_index(params.sample_count + start + workspace[bin])] = pixel;
        workspace[bin] += 1u;
    }
}

@compute @workgroup_size(64)
fn copy_sorted_pixels(
    @builtin(global_invocation_id) id: vec3<u32>,
    @builtin(num_workgroups) groups: vec3<u32>,
) {
    let selection = split_offset();
    let start = workspace[selection];
    let length = workspace[selection + 1u];
    for (var i = id.x; i < length; i += groups.x * 64u) {
        workspace[sample_index(start + i)] = workspace[sample_index(params.sample_count + start + i)];
    }
}

@compute @workgroup_size(8)
fn measure_children(@builtin(local_invocation_index) lane: u32) {
    let selection = split_offset();
    let start = workspace[selection];
    let length = workspace[selection + 1u];
    let count = workspace[0];
    let half = length / 2u;
    measure(start, half, count - 1u, lane);
    measure(start + half, length - half, count, lane);
    if lane == 0u {
        workspace[0] = count + 1u;
    }
}

@compute @workgroup_size(1)
fn finish() {
    var unique_count = 0u;
    for (var i = 0u; i < params.bucket_count; i += 1u) {
        let color = read_bucket(i).color;
        var seen = false;
        for (var j = 0u; j < unique_count; j += 1u) {
            seen = seen || workspace[j + 1u] == color;
        }
        if !seen {
            workspace[unique_count + 1u] = color;
            unique_count += 1u;
        }
    }
    workspace[0] = unique_count;
}
