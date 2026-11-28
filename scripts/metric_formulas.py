"""Render the formula vocabulary used by the metric catalogue as native MathML."""
from html import escape
import re

TOKEN = re.compile(r'\\[a-zA-Z]+|\\.|\d+(?:\.\d+)?|[^\s]')
GREEK = dict(zip(
    'alpha beta gamma delta epsilon varepsilon eta theta kappa lambda mu nu pi rho sigma tau phi psi omega Gamma Delta Theta Lambda Sigma Omega'.split(),
    'αβγδεεηθκλμνπρστφψωΓΔΘΛΣΩ'))
GREEK['ell'] = 'ℓ'
SYMBOLS = {
    'sum': '∑', 'prod': '∏', 'in': '∈', 'notin': '∉', 'times': '×', 'cdot': '⋅',
    'approx': '≈', 'le': '≤', 'leq': '≤', 'ge': '≥', 'geq': '≥', 'neq': '≠',
    'pm': '±', 'infty': '∞', 'partial': '∂', 'nabla': '∇', 'mid': '∣', 'parallel': '∥',
    'lvert': '|', 'rvert': '|', 'vert': '|', 'lVert': '‖', 'rVert': '‖',
    'Vert': '‖', '|': '‖', 'langle': '⟨', 'rangle': '⟩', 'lfloor': '⌊',
    'rfloor': '⌋', 'lceil': '⌈', 'rceil': '⌉', 'ldots': '…', 'cdots': '⋯',
    'to': '→', 'propto': '∝', 'ast': '∗', 'star': '⋆', '{': '{', '}': '}', '%': '%',
}
FUNCTIONS = {'log','ln','exp','min','max','cos','sin','tan','arccos','arctan','arg','det'}
SPACES = {',': '.16em', ':': '.22em', ';': '.28em', '!': '0em', ' ': '.25em', 'quad': '1em', 'qquad': '2em'}
ACCENTS = {'bar': '¯', 'overline': '¯', 'hat': '^', 'tilde': '~'}


def tag(name, children):
    return '<' + name + '>' + children + '</' + name + '>'


class Formula:
    def __init__(self, tex):
        self.tokens = TOKEN.findall(tex)
        self.pos = 0

    def peek(self):
        return self.tokens[self.pos] if self.pos < len(self.tokens) else None

    def take(self):
        token = self.peek()
        if token is None:
            raise ValueError('Unexpected end of formula')
        self.pos += 1
        return token

    def sequence(self, stop=None):
        items = []
        while self.peek() is not None and self.peek() != stop:
            atom = self.atom()
            scripts = {}
            while self.peek() in ('_', '^'):
                kind = self.take()
                if kind in scripts:
                    raise ValueError('Duplicate subscript or superscript')
                scripts[kind] = self.atom()
            if len(scripts) == 2:
                atom = tag('msubsup', atom + scripts['_'] + scripts['^'])
            elif scripts:
                key, value = next(iter(scripts.items()))
                atom = tag('msub' if key == '_' else 'msup', atom + value)
            items.append(atom)
        if stop is not None and self.take() != stop:
            raise ValueError('Unclosed formula group')
        return tag('mrow', ''.join(items))

    def atom(self):
        token = self.take()
        if token == '{':
            return self.sequence(stop='}')
        if token in ('}', '^', '_'):
            raise ValueError('Missing formula operand')
        if token.startswith('\\'):
            return self.command(token[1:])
        if token[0].isdigit():
            return tag('mn', token)
        if token.isalpha():
            return tag('mi', escape(token))
        if token in '()[]|':
            return '<mo stretchy="false">' + token + '</mo>'
        return tag('mo', escape('−' if token == '-' else token))

    def delimiter(self):
        token = self.take()
        glyph = SYMBOLS.get(token[1:], token) if token.startswith('\\') else token
        if glyph == '.':
            return ''
        if glyph not in '()[]|‖{}⟨⟩⌊⌋⌈⌉':
            raise ValueError('Unsupported fence: ' + token)
        return '<mo stretchy="true">' + escape(glyph) + '</mo>'

    def command(self, name):
        if name in ('frac', 'dfrac', 'tfrac'):
            return tag('mfrac', self.atom() + self.atom())
        if name == 'sqrt':
            if self.peek() == '[':
                raise ValueError('Use an explicit exponent for nth roots')
            return tag('msqrt', self.atom())
        if name == 'left':
            opening = self.delimiter()
            inside = self.sequence(stop=r'\right')
            return tag('mrow', opening + inside + self.delimiter())
        if name in ('big', 'Big', 'bigl', 'bigr', 'Bigl', 'Bigr'):
            return self.delimiter()
        if name in ('mathrm','operatorname','text','mathbf','mathcal','mathbb','mathit'):
            if self.take() != '{':
                raise ValueError('Expected braced argument for ' + name)
            words = []
            while self.peek() != '}':
                part = self.take()
                if part in ('{', '^', '_') or part.startswith('\\'):
                    raise ValueError('Only plain labels allowed inside ' + name)
                words.append(part)
            self.take()
            # The catalogue uses short variable names and function labels here.
            word = escape(''.join(words))
            if name == 'text':
                return tag('mtext', word)
            variant = {'mathbf':'bold','mathcal':'script','mathbb':'double-struck','mathit':'italic'}.get(name,'normal')
            return f'<mi mathvariant="{variant}">{word}</mi>'
        if name in FUNCTIONS:
            return '<mi mathvariant="normal">' + name + '</mi>'
        if name in GREEK:
            return tag('mi', GREEK[name])
        if name in SYMBOLS:
            return tag('mo', escape(SYMBOLS[name]))
        if name in ACCENTS:
            return '<mover accent="true">' + self.atom() + tag('mo', ACCENTS[name]) + '</mover>'
        if name in SPACES:
            return f'<mspace width="{SPACES[name]}"></mspace>'
        raise ValueError('Unsupported formula command: ' + name)


def render_metric_formula(metric):
    try:
        math = Formula(metric['tex']).sequence()
    except (ValueError, KeyError) as exc:
        raise ValueError(f'Invalid formula for {metric["id"]}: {exc}') from exc
    return ('<div class="measure-equation">'
            '<math xmlns="http://www.w3.org/1998/Math/MathML" display="block">' + math + '</math>'
            '<span class="formula-fallback">' + escape(metric['formula']) + '</span></div>')
