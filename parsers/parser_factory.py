from parsers.base_parser import BaseParser


class ParserFactory:
    @staticmethod
    def get_parser(language: str) -> BaseParser:
        lang = language.lower().strip()

        if lang == "python":
            from parsers.python.python_parser import PythonParser
            return PythonParser()

        if lang == "java":
            from parsers.java.runner import JavaParserRunner
            return JavaParserRunner()

        raise ValueError(f"Unsupported language: '{language}'. Supported: python, java")
