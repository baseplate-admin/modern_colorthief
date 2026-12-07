use std::{io::Write, path::PathBuf, process::ExitCode};

use clap::Parser;
use modern_colorthief_core::{ColorthiefError, Rgb};

type ExtractPalette = fn(&[u8], u32, u32, u8, u8) -> Result<Vec<Rgb>, ColorthiefError>;

/// Extract dominant colors from an image.
#[derive(Parser)]
#[command(version)]
struct Args {
    /// Image file to analyze.
    file: PathBuf,

    /// Print a palette instead of the dominant color.
    #[arg(long)]
    palette: bool,

    /// Sample one pixel per step. Smaller values sample more pixels.
    #[arg(long, default_value_t = 10, value_parser = clap::value_parser!(u8).range(1..=100))]
    quality: u8,

    /// Number of colors to request when printing a palette.
    #[arg(long, default_value_t = 5, value_parser = clap::value_parser!(u8).range(1..))]
    count: u8,
}

pub fn run(extract_palette: ExtractPalette) -> ExitCode {
    let args = Args::parse();
    match print_colors(args, extract_palette) {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("Error processing image: {error}");
            ExitCode::FAILURE
        }
    }
}

fn print_colors(
    args: Args,
    extract_palette: ExtractPalette,
) -> Result<(), Box<dyn std::error::Error>> {
    let image = image::ImageReader::open(&args.file)?
        .with_guessed_format()?
        .decode()?
        .into_rgba8();
    let count = if args.palette { args.count } else { 5 };
    let colors = extract_palette(
        image.as_raw(),
        image.width(),
        image.height(),
        count,
        args.quality,
    )?;
    let mut stdout = std::io::stdout().lock();
    let limit = if args.palette { colors.len() } else { 1 };
    for (red, green, blue) in colors.into_iter().take(limit) {
        writeln!(stdout, "#{red:02x}{green:02x}{blue:02x}")?;
    }
    Ok(())
}
