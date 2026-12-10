import {
  keys,
  isObject,
  isPlainObject,
  isString,
  isNumber,
  isArrayLike,
  isArray,
  toArray,
  includes
} from 'lodash-es';

import Fragment from './Fragment';
import DynamicValue from './DynamicValue';
import DynamicNode from './DynamicNode';
import State from './State';

export function assignProperties(object, nestedProperties) {
  if (!isPlainObject(nestedProperties)) {
    throw 'the second argument to assignProperties can only be assigned using a plain object';
  }

  const propertyKeys = keys(nestedProperties);
  let i, key, normalKey, value;
  for (i = 0; i < propertyKeys.length; i++) {
    key = propertyKeys[i];
    normalKey = normalizePropertyName(key);
    value = nestedProperties[key];
    if (key === 'children' && isAppendable(object)) {
      append(object, value);
    } else if (isPlainObject(value) && isObject(object[normalKey])) {
      assignProperties(object[normalKey], value);
    } else if (value instanceof DynamicValue) {
      value.bindProperty(object, normalKey);
    } else if (value instanceof State) {
      new DynamicValue(value).bindProperty(object, normalKey);
    } else {
      object[normalKey] = value;
    }
  }
}

export function isAppendable(object) {
  return typeof object.appendChild === 'function';
}

export function ensureValidChildObject(object) {
  if (object instanceof Fragment ||
      object instanceof Node) {
    return object;
  }

  if (isString(object)) {
    return document.createTextNode(object);
  }

  if (isNumber(object)) {
    return document.createTextNode(object.toString());
  }

  if (isArrayLike(object)) {
    return new Fragment(toArray(object).map(ensureValidChildObject));
  }

  throw ('object in a child element context must be a docu Fragment, ' +
         'a string, a DOM Node, or an Array of such objects');
}

export function ensureSingleNode(object) {
  if (object instanceof Fragment) {
    throw 'docu Fragment object has no singular DOM node';
  }

  if (isArray(object)) {
    throw 'Array has no singular DOM node';
  }

  return ensureValidChildObject(object);
}

export function flatDOMNodeArray(args) {
  return args.map((object) => {
    const validObject = ensureValidChildObject(object);

    if (validObject instanceof Fragment) {
      return flatDOMNodeArray(validObject.children);
    }

    return ensureSingleNode(validObject)
  }).flat();
}

// Recursively copies the values of parentNode, previousSibling, and nextSibling
// to all children of the fragment
export function prepareFragmentForDOM(fragment) {
  fragment.children.forEach((child, index) => {
    if (child instanceof Fragment) {
      child.parentNode = fragment.parentNode
      child.previousSibling =
        (index === 0) ? fragment.previousSibling : fragment.children[index - 1];
      child.nextSibling =
        (index === fragment.children.length - 1) ? fragment.nextSibling : fragment.children[index + 1];

      prepareFragmentForDOM(child);
    }
  });
}

const alwaysLowerCasePropertyNames = [
  'onclick',
  'onkeyup',
  'onchange'
  // TODO: list all the things
];

const attributeAliases = {
  'class': 'className'
};

export function normalizePropertyName(key) {
  const alias = attributeAliases[key]

  if (!!alias) {
    return alias;
  }

  if (includes(alwaysLowerCasePropertyNames, key.toLowerCase())) {
    return key.toLowerCase();
  }

  return key;
}

export function isChildArray(object) {
  if (object instanceof Node || isString(object)) {
    return false;
  }

  return isArrayLike(object);
}

function debug(x) {
  console.log([x, JSON.stringify(x), x && x.constructor.name, isChildArray(x), x instanceof Node])
}

function lastChild(parent) {
  if (parent instanceof Node) {
    return parent.childNodes[parent.childNodes.length - 1];
  }

  if (parent instanceof Fragment) {
    return parent.last();
  }
}

export function append(parent, child) {
  if (!isAppendable(parent)) {
    throw 'parent object cannot be appended to';
  }

  if (isChildArray(child)) {
    const childArray = toArray(child);
    for (let i = 0; i < childArray.length; i++) {
      append(parent, childArray[i]);
    }
    return;
  }

  if (child instanceof DynamicValue) {
    new DynamicNode(child).appendTo(parent);
    return;
  }

  if (child instanceof State) {
    new DynamicNode(
      new DynamicValue(child)
    ).appendTo(parent);
    return;
  }

  const childObject = ensureValidChildObject(child);

  if (childObject instanceof Fragment) {
    childObject.parentNode = parent;
    childObject.previousSibling = lastChild(parent);
    for (let i = 0; i < childObject.children.length; i++) {
      append(parent, childObject.children[i]);
    }
    return;
  }

  parent.appendChild(ensureSingleNode(childObject));
}
