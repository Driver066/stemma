"""Exercise real crops and layout without downloading recognition weights."""

import subprocess
import unittest
from types import SimpleNamespace
from unittest.mock import Mock, patch

from PIL import Image, ImageDraw

from src.main import formulaOcrRegions as regions


def box(x, y, right, bottom):
    return {"box": [[x, y], [right, y], [right, bottom], [x, bottom]]}


def reader(detections, words, formulas):
    return SimpleNamespace(
        mfd=Mock(return_value=detections),
        text_ocr=SimpleNamespace(recognize_only=Mock(side_effect=[{"text": s} for s in words])),
        latex_ocr=SimpleNamespace(recognize=Mock(return_value=[{"text": s} for s in formulas])),
    )


class PrintedText(unittest.TestCase):
    def test_groups_pieces_in_reading_order_without_markdown(self):
        results = [
            (box(2, 44, 35, 54)["box"], "下一段", .97),
            (box(50, 0, 72, 10)["box"], "$5", .96),
            (box(2, 1, 35, 12)["box"], "Cost", .93),
            (box(2, 15, 35, 26)["box"], "12 g", .94),
        ]
        self.assertEqual(regions.plain_text_rows(results), "Cost $5\n12 g\n\n下一段")
        self.assertEqual(regions.plain_text_rows([]), "")


class MixedRecognition(unittest.TestCase):
    def setUp(self):
        self.image = Image.new("RGB", (180, 100), "white")
        self.draw = ImageDraw.Draw(self.image)
        self.dot = (150, 23, 152, 25)

    def test_inline_order_and_punctuation(self):
        for x in [5, 40, 75, 115]:
            self.draw.rectangle((x, 8, x + 20, 25), fill="black")
        self.draw.rectangle(self.dot, fill="black")
        # Detector order differs from reading order. Last box includes the period.
        engine = reader([box(110, 5, 155, 28), box(39, 7, 59, 26)], ["若", "则"], ["y=4", "x=2"])
        self.assertEqual(regions.read_regions(self.image, engine), "若 $x=2$ 则 $y=4$.")
        patches = engine.latex_ocr.recognize.call_args.args[0]
        self.assertEqual([im.size for im in patches], [(33, 30), (33, 30)])
        self.assertEqual(patches[0].getpixel((0, 0)), (255, 255, 255))

    def test_two_lines_and_fraction_with_faint_edge(self):
        self.draw.rectangle((5, 5, 90, 22), fill="black")
        self.draw.rectangle((70, 40, 90, 55), fill="black")
        self.draw.rectangle((63, 60, 96, 61), fill="black")
        self.draw.rectangle((70, 65, 90, 80), fill="black")
        self.draw.point((62, 60), fill=(179, 179, 179))
        engine = reader([box(60, 39, 101, 82)], ["结果"], [r"\frac{a}{b}"])
        self.assertEqual(regions.read_regions(self.image, engine), "结果\n$$\\frac{a}{b}$$")

    def test_retry_maps_padded_box_to_original_coordinates(self):
        self.draw.rectangle((5, 10, 22, 30), fill="black")
        engine = reader([], [], ["x"])
        engine.mfd.side_effect = [[], [box(68, 72, 88, 96)]]
        self.assertEqual(regions.read_regions(self.image, engine), "$$x$$")
        self.assertEqual(engine.mfd.call_args.args[0].size, (308, 228))
        self.assertEqual(self.image.size, (180, 100))

    def test_no_formulas_does_not_call_formula_model(self):
        self.draw.rectangle((10, 10, 70, 30), fill="black")
        engine = reader([], ["纯文字"], [])
        self.assertEqual(regions.read_regions(self.image, engine), "纯文字")
        engine.latex_ocr.recognize.assert_not_called()

    def test_english_tool_is_optional_and_keeps_the_first_reading_on_failure(self):
        rows = [[("text", "Cost $5", self.image)]]
        with patch.object(regions.shutil, "which", return_value=None):
            self.assertEqual(regions.markdown_rows(rows), r"Cost \$5")
        with patch.object(regions.shutil, "which", return_value="tesseract"), patch.object(
            regions, "english_text", side_effect=subprocess.TimeoutExpired("tesseract", 5)
        ):
            self.assertEqual(regions.markdown_rows(rows), r"Cost \$5")

    def test_rejects_incomplete_results_instead_of_dropping_formulas(self):
        self.draw.rectangle((5, 10, 22, 30), fill="black")
        with self.assertRaisesRegex(ValueError, "Incomplete"):
            regions.read_regions(self.image, reader([box(4, 8, 24, 32)], [], []))
