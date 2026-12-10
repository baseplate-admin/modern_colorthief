use ash::vk;

use crate::{GpuDevice, GpuInfo};

/// Map a Vulkan physical-device type to the shared `GpuDevice` enum.
/// (Free function rather than `impl From<...>` because `GpuDevice` is
/// defined in `modern-colorthief-core`.)
fn device_type_from_vk(dt: vk::PhysicalDeviceType) -> GpuDevice {
    match dt {
        vk::PhysicalDeviceType::DISCRETE_GPU => GpuDevice::Discrete,
        vk::PhysicalDeviceType::INTEGRATED_GPU => GpuDevice::Integrated,
        vk::PhysicalDeviceType::VIRTUAL_GPU => GpuDevice::Virtual,
        vk::PhysicalDeviceType::CPU => GpuDevice::CPU,
        vk::PhysicalDeviceType::OTHER => GpuDevice::Other,
        _ => GpuDevice::Other,
    }
}

const VK_API_V1_0: u32 = 0x00400000;
const APP_VERSION_0_1_0: u32 = 0x00000100;

static SELECTED_GPUS: std::sync::OnceLock<Option<Vec<usize>>> = std::sync::OnceLock::new();
static SOFTWARE_VULKAN_WARNING: std::sync::OnceLock<()> = std::sync::OnceLock::new();

fn warn_software_vulkan(name: &str) {
    SOFTWARE_VULKAN_WARNING.get_or_init(|| {
        eprintln!(
            "WARNING: Using software Vulkan device ('{name}'). The CPU-only implementation may be faster."
        );
    });
}

/// Vulkan compute backend implementation.
pub struct VulkanBackend;

impl Default for VulkanBackend {
    fn default() -> Self {
        VulkanBackend
    }
}

impl VulkanBackend {
    pub fn new() -> Self {
        VulkanBackend
    }

    /// Platform-specific error when Vulkan is not found.
    fn vulkan_not_found_error() -> modern_colorthief_core::ColorthiefError {
        modern_colorthief_core::ColorthiefError::Backend(Self::vulkan_not_found_msg())
    }

    /// Platform-specific error message when Vulkan is not found.
    fn vulkan_not_found_msg() -> String {
        #[cfg(target_os = "windows")]
        return "Vulkan not found. modern_colorthief GPU mode requires Vulkan ICD loader.\n\
                \n\
                Fix: Install GPU drivers from your hardware vendor:\n\
                • NVIDIA: https://www.nvidia.com/Download/index.aspx\n\
                • AMD: https://www.amd.com/en/support\n\
                • Intel: https://www.intel.com/content/www/us/en/download-center/home.html\n\
                \n\
                Or install the Vulkan SDK with SwiftShader for software rendering:\n\
                https://vulkan.lunarg.com/sdk\n\
                \n\
                Vulkan ICD (vulkan-1.dll) is included with modern GPU drivers."
            .to_string();
        #[cfg(target_os = "linux")]
        return "Vulkan not found. modern_colorthief GPU mode requires the Vulkan loader.\n\
                \n\
                Fix: Install the Vulkan loader package:\n\
                • Debian/Ubuntu: sudo apt install libvulkan1\n\
                • Fedora: sudo dnf install vulkan-loader\n\
                • Arch: sudo pacman -S vulkan-loader\n\
                • openSUSE: sudo zypper in vulkan-loader\n\
                \n\
                Also install GPU-specific Vulkan drivers (e.g., mesa-vulkan-drivers)."
            .to_string();
        #[cfg(target_os = "macos")]
        return "Vulkan not found. macOS does not include native Vulkan support.\n\
                \n\
                Fix: Install MoltenVK to translate Vulkan to Metal:\n\
                • Homebrew: brew install molten-vk\n\
                • Then run: MoltenVKHelper --accept-sla\n\
                \n\
                MoltenVK provides Vulkan ICD on top of Metal."
            .to_string();
        #[cfg(not(any(target_os = "windows", target_os = "linux", target_os = "macos")))]
        {
            "Vulkan not supported on this platform.".to_string()
        }
    }

    /// Find the Vulkan loader library path on this system.
    /// Returns the explicit path if found, or None if not available.
    pub(crate) fn find_vulkan_loader() -> Option<std::path::PathBuf> {
        #[cfg(target_os = "windows")]
        {
            use std::path::PathBuf;

            // Check current directory
            let vulkan_dll = PathBuf::from("vulkan-1.dll");
            if vulkan_dll.exists() {
                return Some(vulkan_dll);
            }

            // Check System32
            if let Ok(system_root) = std::env::var("SystemRoot") {
                let sys_dll = std::path::Path::new(&system_root)
                    .join("System32")
                    .join("vulkan-1.dll");
                if sys_dll.exists() {
                    return Some(sys_dll);
                }
            }

            // Check Vulkan SDK Bin directory
            if let Ok(sdk) = std::env::var("VULKAN_SDK") {
                let sdk_bin_dll = std::path::Path::new(&sdk).join("Bin").join("vulkan-1.dll");
                if sdk_bin_dll.exists() {
                    return Some(sdk_bin_dll);
                }
            }

            // Check PATH directories for vulkan-1.dll
            if let Ok(path_var) = std::env::var("PATH") {
                for dir in std::env::split_paths(&path_var) {
                    let dll_path = dir.join("vulkan-1.dll");
                    if dll_path.exists() {
                        return Some(dll_path);
                    }
                }
            }
            None
        }
        #[cfg(target_os = "linux")]
        {
            let paths = [
                "libvulkan.so",
                "libvulkan.so.1",
                "/usr/lib/libvulkan.so",
                "/usr/lib/libvulkan.so.1",
                "/usr/lib/x86_64-linux-gnu/libvulkan.so",
                "/usr/lib/x86_64-linux-gnu/libvulkan.so.1",
                "/usr/lib/i386-linux-gnu/libvulkan.so",
                "/usr/lib/i386-linux-gnu/libvulkan.so.1",
                "/usr/local/lib/libvulkan.so",
                "/usr/local/lib/libvulkan.so.1",
            ];
            for p in &paths {
                if std::path::Path::new(p).exists() {
                    return Some(std::path::PathBuf::from(p));
                }
            }
            if let Ok(sdk) = std::env::var("VULKAN_SDK") {
                for sub in &[
                    "lib/libvulkan.so",
                    "lib/libvulkan.so.1",
                    "lib/x86_64-linux-gnu/libvulkan.so",
                ] {
                    let sdk_path = format!("{}/{}", sdk, sub);
                    if std::path::Path::new(&sdk_path).exists() {
                        return Some(std::path::PathBuf::from(&sdk_path));
                    }
                }
            }
            // Check LD_LIBRARY_PATH / standard library paths
            if let Ok(ld_path) = std::env::var("LD_LIBRARY_PATH") {
                for dir in std::env::split_paths(&ld_path) {
                    for name in &["libvulkan.so.1", "libvulkan.so"] {
                        let lib = dir.join(name);
                        if lib.exists() {
                            return Some(lib);
                        }
                    }
                }
            }
            None
        }
        #[cfg(target_os = "macos")]
        {
            let paths = [
                "/usr/local/lib/libMoltenVK.dylib",
                "/opt/homebrew/lib/libMoltenVK.dylib",
                "libMoltenVK.dylib",
            ];
            for p in &paths {
                if std::path::Path::new(p).exists() {
                    return Some(std::path::PathBuf::from(p));
                }
            }
            if let Ok(root) = std::env::var("MOLTENVK_ROOT") {
                let moltenvk_path = format!("{}/libMoltenVK.dylib", root);
                if std::path::Path::new(&moltenvk_path).exists() {
                    return Some(std::path::PathBuf::from(&moltenvk_path));
                }
            }
            if let Some(sdk) = std::env::var_os("VULKAN_SDK") {
                let sdk = std::path::Path::new(&sdk);
                for relative_path in ["lib/libMoltenVK.dylib", "macOS/lib/libMoltenVK.dylib"] {
                    let library = sdk.join(relative_path);
                    if library.is_file() {
                        return Some(library);
                    }
                }
            }
            None
        }
        #[cfg(not(any(target_os = "windows", target_os = "linux", target_os = "macos")))]
        {
            None
        }
    }

    /// Create a Vulkan Entry + Instance pair where the Entry outlives the Instance.
    ///
    /// CRITICAL: ash::Entry loaded via `load_from()` must NOT be dropped while
    /// the Instance is in use — the Instance resolves function pointers through
    /// the Entry. Using the Instance after Entry drops is UB (segfaults on
    /// Windows SwiftShader CI).
    fn create_instance_pair(
        &self,
    ) -> Result<(ash::Entry, ash::Instance), modern_colorthief_core::ColorthiefError> {
        let loader_path = Self::find_vulkan_loader().ok_or_else(Self::vulkan_not_found_error)?;

        // Use explicit path loading to avoid DLL search path issues on Windows.
        // This is critical for SwiftShader on CI where vulkan-1.dll is not in PATH.
        let entry = unsafe { ash::Entry::load_from(&loader_path) }
            .map_err(|e| modern_colorthief_core::ColorthiefError::Backend(e.to_string()))?;

        let app_name = c"modern_colorthief";
        let app_info = vk::ApplicationInfo {
            p_application_name: app_name.as_ptr() as *const _,
            application_version: APP_VERSION_0_1_0,
            p_engine_name: app_name.as_ptr() as *const _,
            engine_version: APP_VERSION_0_1_0,
            api_version: VK_API_V1_0,
            ..Default::default()
        };

        let create_info = vk::InstanceCreateInfo {
            p_application_info: &app_info,
            ..Default::default()
        };

        let instance = unsafe { entry.create_instance(&create_info, None) }
            .map_err(|e| modern_colorthief_core::ColorthiefError::Backend(e.to_string()))?;

        Ok((entry, instance))
    }
}

fn vendor_name(vendor_id: u32) -> &'static str {
    match vendor_id {
        0x10DE => "NVIDIA",
        0x1002 => "AMD",
        0x8086 => "Intel",
        0x1028 => "VMware",
        0x1234 => "Mesa (llvmpipe/swrast)",
        0x106B => "Apple (MoltenVK)",
        0x5143 => "Qualcomm (Adreno)",
        0x13B5 => "ARM (Mali/Bifrost)",
        0x1022 => "ATI (legacy AMD)",
        0x14E4 => "Samsung",
        _ => "Unknown",
    }
}

/// Check if a queue family can dispatch compute work.
/// Accepts COMPUTE queues (ideal) or GRAPHICS queues (software Vulkan fallback like lavapipe/SwiftShader).
fn has_compute_queue(queues: &[vk::QueueFamilyProperties]) -> bool {
    queues.iter().any(|q| {
        q.queue_flags.contains(vk::QueueFlags::COMPUTE)
            || q.queue_flags.contains(vk::QueueFlags::GRAPHICS)
    })
}

pub fn list_gpus() -> Result<Vec<crate::GpuInfo>, modern_colorthief_core::ColorthiefError> {
    // Keep Entry alive while Instance is used — Entry must NOT be dropped
    // before Instance operations complete (UB per ash docs).
    let (entry, instance) = VulkanBackend::new().create_instance_pair()?;

    let physical_devices = unsafe { instance.enumerate_physical_devices() }
        .map_err(|e| modern_colorthief_core::ColorthiefError::Backend(e.to_string()))?;

    let mut gpus = Vec::new();
    for (i, pd) in physical_devices.into_iter().enumerate() {
        let props = unsafe { instance.get_physical_device_properties(pd) };
        let queues = unsafe { instance.get_physical_device_queue_family_properties(pd) };
        let has_compute = has_compute_queue(&queues);
        if has_compute {
            let name = unsafe {
                let len = props
                    .device_name
                    .iter()
                    .position(|&c| c == 0)
                    .unwrap_or(256);
                std::str::from_utf8_unchecked(std::slice::from_raw_parts(
                    props.device_name.as_ptr() as *const u8,
                    len,
                ))
                .to_string()
            };
            let device_type = device_type_from_vk(props.device_type);
            let vendor = vendor_name(props.vendor_id);

            if device_type == GpuDevice::CPU {
                warn_software_vulkan(&name);
            }

            gpus.push(GpuInfo {
                index: i,
                name,
                device_type,
                vendor_name: vendor.to_string(),
            });
        }
    }

    // Entry is dropped here, after all Instance operations complete.
    drop(entry);
    Ok(gpus)
}

/// Select specific GPUs by index. Pass `None` to use all available GPUs.
pub fn select_gpu(indices: Option<Vec<usize>>) {
    let _ = SELECTED_GPUS.set(indices);
}

// ---------------------------------------------------------------------------
// Vulkan compute dispatch. Naga compiles the WGSL shader to SPIR-V.
// ---------------------------------------------------------------------------

const SHADER_WGSL: &str = include_str!("shader.wgsl");

fn backend_err(msg: String) -> modern_colorthief_core::ColorthiefError {
    modern_colorthief_core::ColorthiefError::Backend(msg)
}

/// Compile the WGSL shader to a SPIR-V word vector once per process.
fn shader_spirv() -> Result<Vec<u32>, modern_colorthief_core::ColorthiefError> {
    static CODE: std::sync::OnceLock<Result<Vec<u32>, String>> = std::sync::OnceLock::new();
    let result = CODE.get_or_init(|| {
        let module = naga::front::wgsl::parse_str(SHADER_WGSL)
            .map_err(|e| format!("WGSL parse error: {e}"))?;
        let mut validator = naga::valid::Validator::new(
            naga::valid::ValidationFlags::all(),
            naga::valid::Capabilities::default(),
        );
        let info = validator
            .validate(&module)
            .map_err(|e| format!("WGSL validation error: {e}"))?;
        let options = naga::back::spv::Options::default();
        let spv = naga::back::spv::write_vec(&module, &info, &options, None)
            .map_err(|e| format!("SPIR-V codegen error: {e}"))?;
        Ok(spv)
    });
    result.clone().map_err(backend_err)
}

/// Pick a compute-capable queue family on `physical_device`.
fn pick_queue_family(instance: &ash::Instance, physical_device: vk::PhysicalDevice) -> Option<u32> {
    let queues = unsafe { instance.get_physical_device_queue_family_properties(physical_device) };
    // Prefer a combined GRAPHICS|COMPUTE (general-purpose) family: on some
    // drivers (observed on RTX 5090) the dedicated compute-only family
    // returns stale/zero results for compute dispatches, while the general
    // family is reliable. Fall back to any compute-capable family.
    for (i, q) in queues.iter().enumerate() {
        if q.queue_flags.contains(vk::QueueFlags::COMPUTE)
            && q.queue_flags.contains(vk::QueueFlags::GRAPHICS)
        {
            return Some(i as u32);
        }
    }
    for (i, q) in queues.iter().enumerate() {
        if has_compute_queue(std::slice::from_ref(q)) {
            return Some(i as u32);
        }
    }
    None
}

/// Create a logical device with one queue on the chosen family.
fn create_logical_device(
    instance: &ash::Instance,
    physical_device: vk::PhysicalDevice,
    family_index: u32,
) -> Result<ash::Device, modern_colorthief_core::ColorthiefError> {
    let priority = 1.0f32;
    let queue_info = vk::DeviceQueueCreateInfo {
        queue_family_index: family_index,
        queue_count: 1,
        p_queue_priorities: &priority,
        ..Default::default()
    };

    let create_info = vk::DeviceCreateInfo {
        s_type: vk::StructureType::DEVICE_CREATE_INFO,
        p_next: std::ptr::null(),
        flags: vk::DeviceCreateFlags::empty(),
        queue_create_info_count: 1,
        p_queue_create_infos: &queue_info,
        ..Default::default()
    };

    unsafe { instance.create_device(physical_device, &create_info, None) }
        .map_err(|e| backend_err(e.to_string()))
}

/// Allocate and bind device memory for a buffer. Returns the buffer and its memory handle.
fn create_buffer_with_memory(
    instance: &ash::Instance,
    physical_device: vk::PhysicalDevice,
    device: &ash::Device,
    size_bytes: u64,
    usage: vk::BufferUsageFlags,
) -> Result<(vk::Buffer, vk::DeviceMemory), modern_colorthief_core::ColorthiefError> {
    let buffer_info = vk::BufferCreateInfo {
        size: size_bytes.max(1),
        usage,
        sharing_mode: vk::SharingMode::EXCLUSIVE,
        ..Default::default()
    };
    let buffer = unsafe { device.create_buffer(&buffer_info, None) }
        .map_err(|e| backend_err(e.to_string()))?;

    let reqs = unsafe { device.get_buffer_memory_requirements(buffer) };
    let mem_props = unsafe { instance.get_physical_device_memory_properties(physical_device) };

    // Choose the most local memory type that both supports the buffer's
    // required bits and satisfies the property constraints we need:
    //   - staging buffer (TRANSFER_DST): HOST_VISIBLE|HOST_COHERENT required
    //     (CPU readback) — any host-visible type works.
    //   - all other buffers (STORAGE_BUFFER, UNIFORM_BUFFER): prefer
    //     DEVICE_LOCAL|HOST_VISIBLE|HOST_COHERENT if available (most local,
    //     AND mappable — needed for the map-based uniform buffer upload that
    //     is the only path verified GPU-visible on this platform), falling
    //     back to plain DEVICE_LOCAL (best GPU locality), and finally to any
    //     host-visible type if the device offers no local+visible combination.
    let is_staging = is_host_visible_usage(usage);
    // UNIFORM_BUFFER is uploaded via map/write/unmap → needs HOST_VISIBLE.
    // Transfer and compute commands access the pixel and sample storage buffers → needs pure DEVICE_LOCAL on the
    // RTX 5090; DL|HV|HC left the buffer partially stale for the shader.
    let needs_mappable = usage.contains(vk::BufferUsageFlags::UNIFORM_BUFFER);

    let mut memory_type_index: Option<u32> = None;

    if is_staging || needs_mappable {
        // Host-visible path: prefer DL|HV|HC (most local AND mappable),
        // fall back to any HV|HC.
        for (i, mt) in mem_props.memory_types.iter().enumerate() {
            if ((reqs.memory_type_bits >> i as u32) & 1 == 1)
                && mt.property_flags.contains(
                    vk::MemoryPropertyFlags::DEVICE_LOCAL
                        | vk::MemoryPropertyFlags::HOST_VISIBLE
                        | vk::MemoryPropertyFlags::HOST_COHERENT,
                )
            {
                memory_type_index = Some(i as u32);
                break;
            }
        }
        if memory_type_index.is_none() {
            for (i, mt) in mem_props.memory_types.iter().enumerate() {
                if ((reqs.memory_type_bits >> i as u32) & 1 == 1)
                    && mt.property_flags.contains(
                        vk::MemoryPropertyFlags::HOST_VISIBLE
                            | vk::MemoryPropertyFlags::HOST_COHERENT,
                    )
                {
                    memory_type_index = Some(i as u32);
                    break;
                }
            }
        }
    } else {
        // Pure DEVICE_LOCAL (no HOST_VISIBLE) — reliable for shader I/O.
        for (i, mt) in mem_props.memory_types.iter().enumerate() {
            if ((reqs.memory_type_bits >> i as u32) & 1 == 1)
                && mt
                    .property_flags
                    .contains(vk::MemoryPropertyFlags::DEVICE_LOCAL)
                && !mt
                    .property_flags
                    .contains(vk::MemoryPropertyFlags::HOST_VISIBLE)
            {
                memory_type_index = Some(i as u32);
                break;
            }
        }
        // Fall back: any DEVICE_LOCAL, then any HV|HC.
        if memory_type_index.is_none() {
            for (i, mt) in mem_props.memory_types.iter().enumerate() {
                if ((reqs.memory_type_bits >> i as u32) & 1 == 1)
                    && mt
                        .property_flags
                        .contains(vk::MemoryPropertyFlags::DEVICE_LOCAL)
                {
                    memory_type_index = Some(i as u32);
                    break;
                }
            }
        }
        if memory_type_index.is_none() {
            for (i, mt) in mem_props.memory_types.iter().enumerate() {
                if ((reqs.memory_type_bits >> i as u32) & 1 == 1)
                    && mt.property_flags.contains(
                        vk::MemoryPropertyFlags::HOST_VISIBLE
                            | vk::MemoryPropertyFlags::HOST_COHERENT,
                    )
                {
                    memory_type_index = Some(i as u32);
                    break;
                }
            }
        }
    }
    let memory_type_index = memory_type_index
        .ok_or_else(|| backend_err("No suitable Vulkan memory type found".to_string()))?;

    let alloc_info = vk::MemoryAllocateInfo {
        allocation_size: reqs.size,
        memory_type_index,
        ..Default::default()
    };
    let memory = unsafe { device.allocate_memory(&alloc_info, None) }
        .map_err(|e| backend_err(e.to_string()))?;

    unsafe { device.bind_buffer_memory(buffer, memory, 0) }
        .map_err(|e| backend_err(e.to_string()))?;

    Ok((buffer, memory))
}

/// Whether this buffer must live in host-visible (CPU-mappable) memory.
fn is_host_visible_usage(usage: vk::BufferUsageFlags) -> bool {
    usage.contains(vk::BufferUsageFlags::TRANSFER_DST)
        && !usage.contains(vk::BufferUsageFlags::STORAGE_BUFFER)
}

/// Compute the palette on the Vulkan device and read back the result.
fn dispatch_palette(
    buffer: &[u8],
    color_count: u8,
    quality: u8,
) -> Result<Vec<crate::Rgb>, modern_colorthief_core::ColorthiefError> {
    let (entry, instance) = VulkanBackend::new().create_instance_pair()?;
    let result = dispatch_palette_inner(&instance, buffer, color_count, quality);

    unsafe { instance.destroy_instance(None) };
    drop(entry);
    result
}

fn dispatch_palette_inner(
    instance: &ash::Instance,
    buffer: &[u8],
    color_count: u8,
    quality: u8,
) -> Result<Vec<crate::Rgb>, modern_colorthief_core::ColorthiefError> {
    let physical_devices =
        unsafe { instance.enumerate_physical_devices() }.map_err(|e| backend_err(e.to_string()))?;

    // Prefer discrete, then other GPU devices, then CPU-type software Vulkan
    // devices such as lavapipe or SwiftShader.
    let mut chosen = None;
    let mut fallback = None;
    let mut software_fallback = None;
    let selected = SELECTED_GPUS.get().and_then(Option::as_deref);
    if selected.is_some_and(<[usize]>::is_empty) {
        return Err(backend_err("No GPUs selected".to_string()));
    }
    for (index, &device) in physical_devices.iter().enumerate() {
        if selected.is_some_and(|indices| !indices.contains(&index)) {
            continue;
        }
        let properties = unsafe { instance.get_physical_device_properties(device) };
        if let Some(family) = pick_queue_family(instance, device) {
            if properties.device_type == vk::PhysicalDeviceType::DISCRETE_GPU {
                chosen = Some((device, family, properties));
                break;
            }
            if properties.device_type == vk::PhysicalDeviceType::CPU {
                if software_fallback.is_none() {
                    software_fallback = Some((device, family, properties));
                }
            } else if fallback.is_none() {
                fallback = Some((device, family, properties));
            }
        }
    }
    let (physical_device, family_index, props) = chosen
        .or(fallback)
        .or(software_fallback)
        .ok_or_else(|| backend_err("No Vulkan device with compute support found".to_string()))?;
    if props.device_type == vk::PhysicalDeviceType::CPU {
        let name =
            unsafe { std::ffi::CStr::from_ptr(props.device_name.as_ptr()) }.to_string_lossy();
        warn_software_vulkan(&name);
    }

    let total_pixels = u32::try_from(buffer.len() / 4)
        .map_err(|_| backend_err("Vulkan pixel count exceeds u32".to_string()))?;
    let step = u32::from(quality.max(1));
    let sample_count = total_pixels.div_ceil(step);
    let pixel_bytes = &buffer[..total_pixels as usize * 4];
    let pixel_size = pixel_bytes.len() as u64;
    let bucket_count = u32::from(color_count.max(1)).min(sample_count);
    let palette_size = u64::from(bucket_count + 1) * 4;
    let sort_tiles = sample_count.div_ceil(2048).min(128);
    // Eight words per summary lane, three words for the current split, and
    // one histogram of 256 words per sort tile.
    let scratch_size = (8 * 8 + 3 + u64::from(sort_tiles) * 256) * 4;
    let workspace_size =
        palette_size + u64::from(sample_count) * 8 + u64::from(bucket_count) * 24 + scratch_size;
    let sample_groups = sample_count
        .div_ceil(64)
        .min(props.limits.max_compute_work_group_count[0]);
    let max_storage_size = u64::from(props.limits.max_storage_buffer_range);
    if pixel_size > max_storage_size || workspace_size > max_storage_size {
        return Err(backend_err(
            "Image exceeds the Vulkan storage buffer limit".to_string(),
        ));
    }

    let device = create_logical_device(instance, physical_device, family_index)?;
    let queue = unsafe { device.get_device_queue(family_index, 0) };

    // Vulkan handles are Copy; track everything for unconditional cleanup.
    let mut shader_module = vk::ShaderModule::null();
    let mut set_layout = vk::DescriptorSetLayout::null();
    let mut pipeline_layout = vk::PipelineLayout::null();
    let mut pipelines = [vk::Pipeline::null(); 9];
    let mut pixel_buffer = vk::Buffer::null();
    let mut pixel_memory = vk::DeviceMemory::null();
    let mut uniform_buffer = vk::Buffer::null();
    let mut uniform_memory = vk::DeviceMemory::null();
    let mut workspace_buffer = vk::Buffer::null();
    let mut workspace_memory = vk::DeviceMemory::null();
    let mut staging_buffer = vk::Buffer::null();
    let mut staging_memory = vk::DeviceMemory::null();
    let mut descriptor_pool = vk::DescriptorPool::null();
    let mut command_pool = vk::CommandPool::null();
    let mut fence = vk::Fence::null();
    let mut pixel_src_buffer = vk::Buffer::null();
    let mut pixel_src_memory = vk::DeviceMemory::null();

    let result = (|| -> Result<Vec<crate::Rgb>, modern_colorthief_core::ColorthiefError> {
        // --- Shader module + pipeline layout (with descriptor set) + pipeline ---
        let spirv = shader_spirv()?;
        let shader_info = vk::ShaderModuleCreateInfo {
            code_size: spirv.len() * 4,
            p_code: spirv.as_ptr(),
            ..Default::default()
        };
        shader_module = unsafe { device.create_shader_module(&shader_info, None) }
            .map_err(|e| backend_err(e.to_string()))?;

        // Descriptor set layout matching the WGSL bindings:
        //   0: storage buffer (read)       — pixels
        //   1: uniform buffer              — params
        //   2: storage buffer (read_write) — samples
        let binding_layouts = [
            vk::DescriptorSetLayoutBinding {
                binding: 0,
                descriptor_type: vk::DescriptorType::STORAGE_BUFFER,
                descriptor_count: 1,
                stage_flags: vk::ShaderStageFlags::COMPUTE,
                ..Default::default()
            },
            vk::DescriptorSetLayoutBinding {
                binding: 1,
                descriptor_type: vk::DescriptorType::UNIFORM_BUFFER,
                descriptor_count: 1,
                stage_flags: vk::ShaderStageFlags::COMPUTE,
                ..Default::default()
            },
            vk::DescriptorSetLayoutBinding {
                binding: 2,
                descriptor_type: vk::DescriptorType::STORAGE_BUFFER,
                descriptor_count: 1,
                stage_flags: vk::ShaderStageFlags::COMPUTE,
                ..Default::default()
            },
        ];
        let set_layout_info = vk::DescriptorSetLayoutCreateInfo {
            binding_count: binding_layouts.len() as u32,
            p_bindings: binding_layouts.as_ptr(),
            ..Default::default()
        };
        set_layout = unsafe { device.create_descriptor_set_layout(&set_layout_info, None) }
            .map_err(|e| backend_err(e.to_string()))?;

        let pipeline_layout_info = vk::PipelineLayoutCreateInfo {
            set_layout_count: 1,
            p_set_layouts: &set_layout,
            ..Default::default()
        };
        pipeline_layout = unsafe { device.create_pipeline_layout(&pipeline_layout_info, None) }
            .map_err(|e| backend_err(e.to_string()))?;

        let compute_infos = [
            c"collect_samples",
            c"initialize",
            c"choose_bucket",
            c"count_channels",
            c"prefix_channels",
            c"scatter_pixels",
            c"copy_sorted_pixels",
            c"measure_children",
            c"finish",
        ]
        .map(|name| vk::ComputePipelineCreateInfo {
            stage: vk::PipelineShaderStageCreateInfo {
                stage: vk::ShaderStageFlags::COMPUTE,
                module: shader_module,
                p_name: name.as_ptr(),
                ..Default::default()
            },
            layout: pipeline_layout,
            ..Default::default()
        });
        match unsafe {
            device.create_compute_pipelines(vk::PipelineCache::null(), &compute_infos, None)
        } {
            Ok(created) => pipelines.copy_from_slice(&created),
            Err((created, error)) => {
                for pipeline in created {
                    if pipeline != vk::Pipeline::null() {
                        unsafe { device.destroy_pipeline(pipeline, None) };
                    }
                }
                return Err(backend_err(format!(
                    "Compute pipeline creation failed: {error:?}"
                )));
            }
        }

        // --- Buffers ---
        let params = [sample_count, step, bucket_count, sort_tiles];
        let params_size = size_of_val(&params) as u64;

        let (pb, pm) = create_buffer_with_memory(
            instance,
            physical_device,
            &device,
            pixel_size,
            vk::BufferUsageFlags::STORAGE_BUFFER | vk::BufferUsageFlags::TRANSFER_DST,
        )?;
        pixel_buffer = pb;
        pixel_memory = pm;
        // Uniform buffer: host-visible so the params are uploaded via
        // map/write/unmap. vkCmdUpdateBuffer into host-visible memory left the
        // buffer stale from the GPU's perspective (verified: CPU readback correct,
        // shader echo all zeros), while map-based writes are GPU-visible.
        // (create_buffer_with_memory picks a HOST_VISIBLE type for any usage that
        // is not TRANSFER_DST; UNIFORM_BUFFER is host-visible by that rule.)
        let (ub, um) = create_buffer_with_memory(
            instance,
            physical_device,
            &device,
            params_size,
            vk::BufferUsageFlags::UNIFORM_BUFFER,
        )?;
        uniform_buffer = ub;
        uniform_memory = um;
        let (cb, cm) = create_buffer_with_memory(
            instance,
            physical_device,
            &device,
            workspace_size,
            vk::BufferUsageFlags::STORAGE_BUFFER | vk::BufferUsageFlags::TRANSFER_SRC,
        )?;
        workspace_buffer = cb;
        workspace_memory = cm;
        let (sb, sm) = create_buffer_with_memory(
            instance,
            physical_device,
            &device,
            palette_size,
            vk::BufferUsageFlags::TRANSFER_SRC | vk::BufferUsageFlags::TRANSFER_DST,
        )?;
        staging_buffer = sb;
        staging_memory = sm;

        // --- Descriptor set ---
        let pool_sizes = [
            vk::DescriptorPoolSize {
                ty: vk::DescriptorType::STORAGE_BUFFER,
                descriptor_count: 2,
            },
            vk::DescriptorPoolSize {
                ty: vk::DescriptorType::UNIFORM_BUFFER,
                descriptor_count: 1,
            },
        ];
        let pool_info = vk::DescriptorPoolCreateInfo {
            max_sets: 1,
            pool_size_count: pool_sizes.len() as u32,
            p_pool_sizes: pool_sizes.as_ptr(),
            ..Default::default()
        };
        descriptor_pool = unsafe { device.create_descriptor_pool(&pool_info, None) }
            .map_err(|e| backend_err(e.to_string()))?;

        let alloc_sets_info = vk::DescriptorSetAllocateInfo {
            descriptor_pool,
            descriptor_set_count: 1,
            p_set_layouts: &set_layout,
            ..Default::default()
        };
        let descriptor_sets = unsafe { device.allocate_descriptor_sets(&alloc_sets_info) }
            .map_err(|e| backend_err(e.to_string()))?;
        let descriptor_set = match descriptor_sets.into_iter().next() {
            Some(s) => s,
            None => {
                return Err(backend_err(
                    "Descriptor set allocation returned no sets".to_string(),
                ));
            }
        };

        let buffer_infos = [
            vk::DescriptorBufferInfo {
                buffer: pixel_buffer,
                offset: 0,
                range: vk::WHOLE_SIZE,
            },
            vk::DescriptorBufferInfo {
                buffer: uniform_buffer,
                offset: 0,
                range: vk::WHOLE_SIZE,
            },
            vk::DescriptorBufferInfo {
                buffer: workspace_buffer,
                offset: 0,
                range: vk::WHOLE_SIZE,
            },
        ];
        let write_descs = [
            vk::WriteDescriptorSet {
                dst_set: descriptor_set,
                dst_binding: 0,
                descriptor_count: 1,
                descriptor_type: vk::DescriptorType::STORAGE_BUFFER,
                p_buffer_info: &buffer_infos[0],
                ..Default::default()
            },
            vk::WriteDescriptorSet {
                dst_set: descriptor_set,
                dst_binding: 1,
                descriptor_count: 1,
                descriptor_type: vk::DescriptorType::UNIFORM_BUFFER,
                p_buffer_info: &buffer_infos[1],
                ..Default::default()
            },
            vk::WriteDescriptorSet {
                dst_set: descriptor_set,
                dst_binding: 2,
                descriptor_count: 1,
                descriptor_type: vk::DescriptorType::STORAGE_BUFFER,
                p_buffer_info: &buffer_infos[2],
                ..Default::default()
            },
        ];
        unsafe { device.update_descriptor_sets(&write_descs, &[]) };

        // --- Command pool + fence ---
        let cmd_pool_info = vk::CommandPoolCreateInfo {
            flags: vk::CommandPoolCreateFlags::RESET_COMMAND_BUFFER,
            queue_family_index: family_index,
            ..Default::default()
        };
        command_pool = unsafe { device.create_command_pool(&cmd_pool_info, None) }
            .map_err(|e| backend_err(e.to_string()))?;

        // Fence is passed to `queue_submit` for GPU-side completion tracking.
        // We synchronise on the CPU side with `device_wait_idle()` (which blocks
        // until all previously submitted commands finish) rather than
        // `wait_for_fences`, which has been observed to time out on this
        // platform even for a fence that should have been signalled.
        let fence_info = vk::FenceCreateInfo {
            flags: vk::FenceCreateFlags::empty(),
            ..Default::default()
        };
        fence = unsafe { device.create_fence(&fence_info, None) }
            .map_err(|e| backend_err(e.to_string()))?;

        let alloc_info = vk::CommandBufferAllocateInfo {
            command_pool,
            level: vk::CommandBufferLevel::PRIMARY,
            command_buffer_count: 1,
            ..Default::default()
        };
        let begin_info = vk::CommandBufferBeginInfo {
            flags: vk::CommandBufferUsageFlags::ONE_TIME_SUBMIT,
            ..Default::default()
        };

        // --- Dispatch the compute pass (upload + dispatch in one command buffer) ---
        let cmd_buffers2 = unsafe { device.allocate_command_buffers(&alloc_info) }
            .map_err(|e| backend_err(e.to_string()))?;
        let cmd2 = match cmd_buffers2.into_iter().next() {
            Some(c) => c,
            None => return Err(backend_err("Command buffer allocation failed".to_string())),
        };

        // Upload the shader parameters via map/write/unmap into the host-visible
        // uniform buffer BEFORE recording the command buffer (see comment at
        // buffer creation for why vkCmdUpdateBuffer is not used here).
        {
            let params_bytes: Vec<u8> = params.iter().flat_map(|v| v.to_le_bytes()).collect();
            let ptr = unsafe {
                device.map_memory(uniform_memory, 0, params_size, vk::MemoryMapFlags::empty())
            }
            .map_err(|e| backend_err(format!("map_memory (uniform) failed: {e:?}")))?;
            unsafe {
                std::ptr::copy_nonoverlapping(
                    params_bytes.as_ptr(),
                    ptr as *mut u8,
                    params_bytes.len(),
                );
            }
            unsafe { device.unmap_memory(uniform_memory) };
        }

        // Upload the pixels into a host-visible source buffer via map/write,
        // then transfer to the device-local pixel buffer with vkCmdCopyBuffer
        // (in the same command buffer, before dispatch, so ordering is
        // guaranteed). This replaces vkCmdUpdateBuffer, which is flaky on this
        // platform — some dispatches read stale (all-zero) pixel data, which
        // is the root cause of the flaky all-zero palettes observed in tests.
        let (psb, psm) = create_buffer_with_memory(
            instance,
            physical_device,
            &device,
            pixel_size,
            vk::BufferUsageFlags::TRANSFER_SRC | vk::BufferUsageFlags::TRANSFER_DST,
        )?;
        pixel_src_buffer = psb;
        pixel_src_memory = psm;
        {
            let ptr = unsafe {
                device.map_memory(pixel_src_memory, 0, pixel_size, vk::MemoryMapFlags::empty())
            }
            .map_err(|e| backend_err(format!("map_memory (pixel src) failed: {e:?}")))?;
            unsafe {
                std::ptr::copy_nonoverlapping(
                    pixel_bytes.as_ptr(),
                    ptr as *mut u8,
                    pixel_bytes.len(),
                );
            }
            unsafe { device.unmap_memory(pixel_src_memory) };
        }

        unsafe { device.begin_command_buffer(cmd2, &begin_info) }
            .map_err(|e| backend_err(e.to_string()))?;

        unsafe {
            // Transfer uploaded pixels into the device-local pixel buffer, then
            // dispatch — all in the same command buffer so the GPU sees the data
            // in-order on the same queue.
            let pixel_copy = vk::BufferCopy {
                src_offset: 0,
                dst_offset: 0,
                size: pixel_bytes.len() as u64,
            };
            device.cmd_copy_buffer(cmd2, pixel_src_buffer, pixel_buffer, &[pixel_copy]);
            // Barrier: TRANSFER write → SHADER read of the pixel buffer.
            // Without this the compute shader may read stale (un-copied) pixels.
            device.cmd_pipeline_barrier(
                cmd2,
                vk::PipelineStageFlags::TRANSFER,
                vk::PipelineStageFlags::COMPUTE_SHADER,
                vk::DependencyFlags::empty(),
                &[vk::MemoryBarrier {
                    src_access_mask: vk::AccessFlags::TRANSFER_WRITE,
                    dst_access_mask: vk::AccessFlags::SHADER_READ,
                    ..Default::default()
                }],
                &[],
                &[],
            );
            device.cmd_bind_descriptor_sets(
                cmd2,
                vk::PipelineBindPoint::COMPUTE,
                pipeline_layout,
                0,
                &[descriptor_set],
                &[],
            );
            let [
                sample,
                initialize,
                choose,
                count,
                prefix,
                scatter,
                copy,
                measure,
                finish,
            ] = pipelines;
            let split_passes = [
                (choose, 1),
                (count, sort_tiles),
                (prefix, 1),
                (scatter, sort_tiles),
                (copy, sort_tiles),
                (measure, 1),
            ];
            let dispatches = [(sample, sample_groups), (initialize, 1)]
                .into_iter()
                .chain((1..bucket_count).flat_map(|_| split_passes))
                .chain([(finish, 1)]);
            for (pipeline, groups) in dispatches {
                device.cmd_bind_pipeline(cmd2, vk::PipelineBindPoint::COMPUTE, pipeline);
                device.cmd_dispatch(cmd2, groups, 1, 1);
                if pipeline != finish {
                    device.cmd_pipeline_barrier(
                        cmd2,
                        vk::PipelineStageFlags::COMPUTE_SHADER,
                        vk::PipelineStageFlags::COMPUTE_SHADER,
                        vk::DependencyFlags::empty(),
                        &[vk::MemoryBarrier {
                            src_access_mask: vk::AccessFlags::SHADER_WRITE,
                            dst_access_mask: vk::AccessFlags::SHADER_READ
                                | vk::AccessFlags::SHADER_WRITE,
                            ..Default::default()
                        }],
                        &[],
                        &[],
                    );
                }
            }
            // Barrier: SHADER write → TRANSFER read of the palette.
            device.cmd_pipeline_barrier(
                cmd2,
                vk::PipelineStageFlags::COMPUTE_SHADER,
                vk::PipelineStageFlags::TRANSFER,
                vk::DependencyFlags::empty(),
                &[vk::MemoryBarrier {
                    src_access_mask: vk::AccessFlags::SHADER_WRITE,
                    dst_access_mask: vk::AccessFlags::TRANSFER_READ,
                    ..Default::default()
                }],
                &[],
                &[],
            );
        }

        // Copy the palette to the host-visible staging buffer so the
        // CPU can map it back after the compute pass.
        let copy_region = vk::BufferCopy {
            src_offset: 0,
            dst_offset: 0,
            size: palette_size,
        };
        unsafe { device.cmd_copy_buffer(cmd2, workspace_buffer, staging_buffer, &[copy_region]) };

        unsafe { device.end_command_buffer(cmd2) }.map_err(|e| backend_err(e.to_string()))?;

        let submit_info2 = vk::SubmitInfo {
            command_buffer_count: 1,
            p_command_buffers: &cmd2,
            ..Default::default()
        };
        unsafe { device.queue_submit(queue, &[submit_info2], fence) }
            .map_err(|e| backend_err(e.to_string()))?;
        // Block until all previously submitted commands complete.
        unsafe { device.device_wait_idle() }
            .map_err(|e| backend_err(format!("Dispatch wait_idle failed: {e:?}")))?;

        // Read the palette prefix without transferring the scratch data.
        let mapped_ptr = unsafe {
            device.map_memory(staging_memory, 0, palette_size, vk::MemoryMapFlags::empty())
        }
        .map_err(|e| backend_err(format!("map_memory failed: {e:?}")))?;

        let words = unsafe {
            std::slice::from_raw_parts(mapped_ptr.cast::<u32>(), bucket_count as usize + 1)
        };
        let count = words[0] as usize;
        let palette = words.get(1..=count).filter(|_| count != 0).map(|colors| {
            colors
                .iter()
                .map(|color| (*color as u8, (*color >> 8) as u8, (*color >> 16) as u8))
                .collect()
        });
        unsafe { device.unmap_memory(staging_memory) };
        palette.ok_or_else(|| backend_err("Vulkan returned an invalid palette length".to_string()))
    })();

    unsafe {
        device.device_wait_idle().ok();
        if pixel_src_buffer != vk::Buffer::null() {
            device.destroy_buffer(pixel_src_buffer, None);
        }
        if pixel_src_memory != vk::DeviceMemory::null() {
            device.free_memory(pixel_src_memory, None);
        }
        if fence != vk::Fence::null() {
            device.destroy_fence(fence, None);
        }
        if command_pool != vk::CommandPool::null() {
            device.destroy_command_pool(command_pool, None);
        }
        if descriptor_pool != vk::DescriptorPool::null() {
            device.destroy_descriptor_pool(descriptor_pool, None);
        }
        if staging_buffer != vk::Buffer::null() {
            device.destroy_buffer(staging_buffer, None);
        }
        if staging_memory != vk::DeviceMemory::null() {
            device.free_memory(staging_memory, None);
        }
        if workspace_buffer != vk::Buffer::null() {
            device.destroy_buffer(workspace_buffer, None);
        }
        if workspace_memory != vk::DeviceMemory::null() {
            device.free_memory(workspace_memory, None);
        }
        if uniform_buffer != vk::Buffer::null() {
            device.destroy_buffer(uniform_buffer, None);
        }
        if uniform_memory != vk::DeviceMemory::null() {
            device.free_memory(uniform_memory, None);
        }
        if pixel_buffer != vk::Buffer::null() {
            device.destroy_buffer(pixel_buffer, None);
        }
        if pixel_memory != vk::DeviceMemory::null() {
            device.free_memory(pixel_memory, None);
        }
        for pipeline in pipelines {
            if pipeline != vk::Pipeline::null() {
                device.destroy_pipeline(pipeline, None);
            }
        }
        if pipeline_layout != vk::PipelineLayout::null() {
            device.destroy_pipeline_layout(pipeline_layout, None);
        }
        if set_layout != vk::DescriptorSetLayout::null() {
            device.destroy_descriptor_set_layout(set_layout, None);
        }
        if shader_module != vk::ShaderModule::null() {
            device.destroy_shader_module(shader_module, None);
        }
        device.destroy_device(None);
    }

    result
}

pub fn gpu_extract(
    buffer: &[u8],
    width: u32,
    height: u32,
    color_count: u8,
    quality: u8,
) -> Result<Vec<crate::Rgb>, modern_colorthief_core::ColorthiefError> {
    modern_colorthief_core::validate_buffer(buffer, width, height)?;

    dispatch_palette(buffer, color_count, quality)
}

#[cfg(test)]
mod tests {
    use super::*;

    // --- vendor_name ---

    #[test]
    fn test_vendor_nvidia() {
        assert_eq!(vendor_name(0x10DE), "NVIDIA");
    }

    #[test]
    fn test_vendor_amd() {
        assert_eq!(vendor_name(0x1002), "AMD");
    }

    #[test]
    fn test_vendor_intel() {
        assert_eq!(vendor_name(0x8086), "Intel");
    }

    #[test]
    fn test_vendor_apple_moltenvk() {
        assert_eq!(vendor_name(0x106B), "Apple (MoltenVK)");
    }

    #[test]
    fn test_vendor_mesa() {
        assert_eq!(vendor_name(0x1234), "Mesa (llvmpipe/swrast)");
    }

    #[test]
    fn test_vendor_unknown() {
        assert_eq!(vendor_name(0xDEAD), "Unknown");
    }

    // --- has_compute_queue ---

    #[test]
    fn test_has_compute_queue_compute_flag() {
        let queues = vec![vk::QueueFamilyProperties {
            queue_flags: vk::QueueFlags::COMPUTE,
            ..Default::default()
        }];
        assert!(has_compute_queue(&queues));
    }

    #[test]
    fn test_has_compute_queue_graphics_flag() {
        let queues = vec![vk::QueueFamilyProperties {
            queue_flags: vk::QueueFlags::GRAPHICS,
            ..Default::default()
        }];
        assert!(has_compute_queue(&queues));
    }

    #[test]
    fn test_has_compute_queue_combined() {
        let queues = vec![vk::QueueFamilyProperties {
            queue_flags: vk::QueueFlags::GRAPHICS | vk::QueueFlags::COMPUTE,
            ..Default::default()
        }];
        assert!(has_compute_queue(&queues));
    }

    #[test]
    fn test_has_compute_queue_transfer_only() {
        let queues = vec![vk::QueueFamilyProperties {
            queue_flags: vk::QueueFlags::TRANSFER,
            ..Default::default()
        }];
        assert!(!has_compute_queue(&queues));
    }

    #[test]
    fn test_has_compute_queue_empty_flags() {
        let queues = vec![vk::QueueFamilyProperties {
            queue_flags: vk::QueueFlags::empty(),
            ..Default::default()
        }];
        assert!(!has_compute_queue(&queues));
    }

    #[test]
    fn test_has_compute_queue_empty_list() {
        let queues: Vec<vk::QueueFamilyProperties> = vec![];
        assert!(!has_compute_queue(&queues));
    }

    // --- GpuDevice mapping ---

    #[test]
    fn test_gpu_device_discrete() {
        assert_eq!(
            device_type_from_vk(vk::PhysicalDeviceType::DISCRETE_GPU),
            GpuDevice::Discrete
        );
    }

    #[test]
    fn test_gpu_device_integrated() {
        assert_eq!(
            device_type_from_vk(vk::PhysicalDeviceType::INTEGRATED_GPU),
            GpuDevice::Integrated
        );
    }

    #[test]
    fn test_gpu_device_virtual() {
        assert_eq!(
            device_type_from_vk(vk::PhysicalDeviceType::VIRTUAL_GPU),
            GpuDevice::Virtual
        );
    }

    #[test]
    fn test_gpu_device_cpu() {
        assert_eq!(
            device_type_from_vk(vk::PhysicalDeviceType::CPU),
            GpuDevice::CPU
        );
    }

    #[test]
    fn test_gpu_device_other() {
        assert_eq!(
            device_type_from_vk(vk::PhysicalDeviceType::OTHER),
            GpuDevice::Other
        );
    }

    // --- shader compilation (no GPU required) ---

    #[test]
    fn test_shader_compiles_to_spirv() {
        let spv = shader_spirv().expect("WGSL should compile to SPIR-V");
        assert!(!spv.is_empty());
        // SPIR-V magic number is 0x07230203.
        assert_eq!(spv[0], 0x0723_0203);
    }

    // --- gpu_extract edge cases ---

    #[test]
    fn test_extract_empty_buffer() {
        let result = gpu_extract(&[], 0, 0, 5, 1);
        assert!(result.is_err());
        assert!(result.unwrap_err().to_string().contains("Empty"));
    }

    #[test]
    fn test_extract_insufficient_pixels() {
        // 1 pixel worth of data (4 bytes)
        let result = gpu_extract(&[255, 0, 0, 255], 1, 1, 5, 1);
        // May succeed or fail depending on GPU availability — both are valid.
        // Just verify it doesn't panic.
        let _ = result;
    }

    #[test]
    fn test_extract_solid_color() {
        // 4x4 solid red image (64 bytes). With a GPU present this should return
        // red as the dominant color; without one it errors — both are acceptable.
        let mut buf = vec![0u8; 16 * 4];
        for px in buf.chunks_mut(4) {
            px[0] = 255;
            px[3] = 255;
        }
        let result = gpu_extract(&buf, 4, 4, 5, 1);
        if let Ok(colors) = result {
            assert!(!colors.is_empty());
            // The dominant color of a solid red image must be (close to) red.
            let (r, g, b) = colors[0];
            assert!(r > 200);
            assert!(g < 60);
            assert!(b < 60);
        }
    }
}
