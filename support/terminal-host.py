"""Run Mosslamp in a fullscreen GTK terminal and bridge touchscreen input."""

import argparse
import json
import os
import sys
import time
from pathlib import Path

import gi

gi.require_version("Gtk", "3.0")
gi.require_version("Gdk", "3.0")
gi.require_version("Vte", "2.91")
from gi.repository import Gdk, Gio, GLib, Gtk, Pango, Vte


def open_dashboard(bun, app_directory):
    exit_code = 0
    window = Gtk.Window(title="苔灯 · Mosslamp")
    window.set_decorated(False)
    window.connect("destroy", Gtk.main_quit)

    terminal = Vte.Terminal()
    terminal.set_font(Pango.FontDescription.from_string("DejaVu Sans Mono 17"))
    terminal.set_audible_bell(False)
    terminal.set_scrollback_lines(0)
    terminal.set_mouse_autohide(True)
    terminal.set_cjk_ambiguous_width(1)
    terminal.set_xalign(Vte.Align.START)
    terminal.set_yalign(Vte.Align.START)
    ink, paper = Gdk.RGBA(), Gdk.RGBA()
    ink.parse("#173929")
    paper.parse("#f4f2e7")
    terminal.set_color_foreground(ink)
    terminal.set_color_background(paper)
    style = Gtk.CssProvider()
    style.load_from_data(b"vte-terminal { padding: 0; border: 0; }")
    terminal.get_style_context().add_provider(style, Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION)

    terminal.add_events(Gdk.EventMask.TOUCH_MASK)
    gesture = Gtk.GestureMultiPress.new(terminal)
    gesture.set_touch_only(True)
    gesture.set_propagation_phase(Gtk.PropagationPhase.CAPTURE)
    touch_log = os.environ.get("MOSSLAMP_WAYLAND_TOUCH_LOG")

    def touch_pressed(controller, _count, x, y):
        sequence = controller.get_last_updated_sequence()
        event = controller.get_last_event(sequence)
        if event is None or event.type != Gdk.EventType.TOUCH_BEGIN:
            return
        col = int(x // terminal.get_char_width()) + 1
        row = int(y // terminal.get_char_height()) + 1
        if not (1 <= col <= terminal.get_column_count() and 1 <= row <= terminal.get_row_count()):
            return

        controller.set_state(Gtk.EventSequenceState.CLAIMED)
        terminal.grab_focus()
        # Convert a Wayland touchscreen press to the SGR mouse protocol OpenTUI reads.
        terminal.feed_child(f"\x1b[<0;{col};{row}M\x1b[<0;{col};{row}m".encode())
        if touch_log:
            device = event.get_source_device()
            sample = {"time": time.time(), "device": device.get_name() if device else None,
                      "column": col, "row": row, "x": round(x), "y": round(y)}
            with open(touch_log, "a", encoding="utf-8") as handle:
                handle.write(json.dumps(sample) + "\n")

    gesture.connect("pressed", touch_pressed)

    def child_exited(_terminal, status):
        nonlocal exit_code
        result = os.waitstatus_to_exitcode(status)
        exit_code = result if result >= 0 else 128 - result
        if exit_code:
            print(f"Mosslamp exited with status {exit_code}", file=sys.stderr)
        window.destroy()

    terminal.connect("child-exited", child_exited)
    window.add(terminal)
    window.fullscreen()
    window.show_all()
    terminal.grab_focus()

    def spawned(_terminal, _pid, error, _data):
        nonlocal exit_code
        if error:
            exit_code = 1
            print(f"Mosslamp launch failed: {error}", file=sys.stderr)
            window.destroy()

    # Keep the terminal child in mosslamp.service so stop/restart manage both processes.
    spawn_flags = GLib.SpawnFlags(Vte.SPAWN_NO_SYSTEMD_SCOPE)
    terminal.spawn_async(
        Vte.PtyFlags.DEFAULT, str(app_directory), [str(bun), "run", "src/dashboard.ts"],
        None, spawn_flags, None, None, 10_000, Gio.Cancellable(), spawned, window,
    )
    Gtk.main()
    return exit_code


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("bun", type=Path, help="path to the Bun executable")
    parser.add_argument("app_root", type=Path, help="Mosslamp installation root")
    args = parser.parse_args()
    sys.exit(open_dashboard(args.bun.resolve(), args.app_root.resolve()))
