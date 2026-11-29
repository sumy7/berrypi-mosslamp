"""Run Mosslamp in a fullscreen GTK terminal and forward touch as mouse input."""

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


def connect_touch_input(terminal, touch_log):
    active_sequence = None
    last_cell = None

    def send_mouse(button, cell, suffix="M"):
        col, row = cell
        terminal.feed_child(f"\x1b[<{button};{col};{row}{suffix}".encode())

    def touch_event(_terminal, event):
        nonlocal active_sequence, last_cell
        sequence = event.get_event_sequence()
        begin = event.type == Gdk.EventType.TOUCH_BEGIN
        if sequence is None or (begin and active_sequence is not None):
            return True
        if not begin and sequence != active_sequence:
            return True

        valid, x, y = event.get_coords()
        char_width, char_height = terminal.get_char_width(), terminal.get_char_height()
        columns, rows = terminal.get_column_count(), terminal.get_row_count()
        cell = last_cell
        if valid and min(char_width, char_height, columns, rows) > 0:
            col, row = int(x // char_width) + 1, int(y // char_height) + 1
            if begin and not (1 <= col <= columns and 1 <= row <= rows):
                return True
            cell = (max(1, min(col, columns)), max(1, min(row, rows)))
        if cell is None:
            return True

        if begin:
            active_sequence, last_cell = sequence, cell
            terminal.grab_focus()
            send_mouse(0, cell)
            if touch_log:
                device = event.get_source_device()
                sample = {"time": time.time(), "device": device.get_name() if device else None,
                          "column": cell[0], "row": cell[1], "x": round(x), "y": round(y)}
                with open(touch_log, "a", encoding="utf-8") as handle:
                    handle.write(json.dumps(sample) + "\n")
        elif event.type == Gdk.EventType.TOUCH_CANCEL:
            # Cancel coordinates need not represent the last actual drag position.
            send_mouse(0, last_cell, "m")
            active_sequence = last_cell = None
        else:
            if cell != last_cell:
                send_mouse(32, cell)
                last_cell = cell
            if event.type == Gdk.EventType.TOUCH_END:
                send_mouse(0, cell, "m")
                active_sequence = last_cell = None

        # Consume touch before GTK's default handler emulates a second mouse click.
        return True

    terminal.add_events(Gdk.EventMask.TOUCH_MASK)
    terminal.connect("touch-event", touch_event)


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

    connect_touch_input(terminal, os.environ.get("MOSSLAMP_WAYLAND_TOUCH_LOG"))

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
        Vte.PtyFlags.DEFAULT, str(app_directory), [str(bun), "run", "src/desktop/index.ts"],
        ["MOSSLAMP_VTE_HOST=1"], spawn_flags, None, None, 10_000, Gio.Cancellable(), spawned, window,
    )
    Gtk.main()
    return exit_code


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("bun", type=Path, help="path to the Bun executable")
    parser.add_argument("app_root", type=Path, help="Mosslamp installation root")
    args = parser.parse_args()
    sys.exit(open_dashboard(args.bun.resolve(), args.app_root.resolve()))
